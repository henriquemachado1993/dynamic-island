//! A system reached by its address, over what MCP calls Streamable HTTP. The key goes to that address and to no other:
//! an answer that sends somewhere else is not followed.

use super::{Carrier, Trouble};
use crate::rick::minds::web::wait;
use crate::rick::minds::Stop;
use reqwest::header::{HeaderName, HeaderValue};
use reqwest::{redirect::Policy, Client, RequestBuilder, Response, StatusCode, Url};
use serde_json::Value;
use std::net::IpAddr;
use std::sync::OnceLock;
use std::time::Duration;

const LARGEST: usize = 8 * 1024 * 1024;
const SESSION: &str = "mcp-session-id";

fn is_this_computer(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default().trim_matches(['[', ']']);
    host == "localhost" || host.parse::<IpAddr>().is_ok_and(|ip| ip.is_loopback())
}
/// Names and numbers that only exist inside a home or an office.
fn is_nearby(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_private() || ip.is_loopback(),
        Ok(IpAddr::V6(ip)) => ip.is_loopback(),
        Err(_) => is_this_computer(url) || (!host.is_empty() && !host.contains('.') && !host.contains(':')) || [".local", ".lan", ".home", ".home.arpa", ".internal"].iter().any(|end| host.ends_with(end)),
    }
}
/// Without encryption, anyone on the way reads the key: only inside the home, where the page warns about it.
pub fn checked(place: &str) -> Result<Url, Trouble> {
    let url = Url::parse(place.trim()).map_err(|_| Trouble::Wrong("this is not a whole address".into()))?;
    let is_plain = url.username().is_empty() && url.password().is_none();
    let is_safe = url.scheme() == "https" || (url.scheme() == "http" && is_nearby(&url));
    if is_plain && is_safe { Ok(url) } else { Err(Trouble::Wrong("the address has to start with https://".into())) }
}

/// A proxy of the network would look for this computer somewhere else.
pub fn client(url: &Url) -> &'static Client {
    static FAR: OnceLock<Client> = OnceLock::new();
    static HERE: OnceLock<Client> = OnceLock::new();
    let build = |builder: reqwest::ClientBuilder| builder.redirect(Policy::none()).build().unwrap_or_default();
    if is_this_computer(url) { HERE.get_or_init(|| build(Client::builder().no_proxy())) } else { FAR.get_or_init(|| build(Client::builder())) }
}

pub struct ByAddress { address: Url, headers: Vec<(HeaderName, HeaderValue)>, session: Option<HeaderValue> }
impl ByAddress {
    pub fn new(place: &str, headers: impl IntoIterator<Item = (String, String)>) -> Result<Self, Trouble> {
        let read = |(name, value): (String, String)| {
            let mut value = HeaderValue::from_str(value.trim()).ok()?;
            value.set_sensitive(true);
            Some((HeaderName::from_bytes(name.trim().as_bytes()).ok()?, value))
        };
        let headers = headers.into_iter().map(read).collect::<Option<_>>().ok_or(Trouble::Wrong("the key has letters that cannot be sent".into()))?;
        Ok(ByAddress { address: checked(place)?, headers, session: None })
    }
}

/// The messages in a stream of events, as its pieces arrive.
#[derive(Default)]
struct Events { left: Vec<u8>, data: String }
impl Events {
    fn take(&mut self, piece: &[u8]) -> Vec<Value> {
        self.left.extend_from_slice(piece);
        let mut found = vec![];
        while let Some(end) = self.left.iter().position(|byte| *byte == b'\n') {
            let line: Vec<u8> = self.left.drain(..=end).collect();
            let line = String::from_utf8_lossy(&line);
            let line = line.trim_end_matches(['\r', '\n']);
            if let Some(data) = line.strip_prefix("data:") { self.data += data.strip_prefix(' ').unwrap_or(data); self.data.push('\n') }
            else if line.is_empty() { found.extend(serde_json::from_str(&std::mem::take(&mut self.data)).ok()) }
        }
        found
    }
}
fn is_answer_to(id: &Value, message: &Value) -> bool {
    message["id"] == *id && message.get("method").is_none()
}

async fn read_answer(mut answer: Response, id: &Value) -> Result<Value, Trouble> {
    let status = answer.status();
    let is_stream = answer.headers().get("content-type").and_then(|kind| kind.to_str().ok()).is_some_and(|kind| kind.starts_with("text/event-stream"));
    let (mut events, mut whole, mut size) = (Events::default(), vec![], 0);
    while let Some(piece) = answer.chunk().await.map_err(|_| Trouble::Offline)? {
        size += piece.len();
        if size > LARGEST { return Err(Trouble::Wrong("the answer is too big".into())) }
        if !is_stream { whole.extend_from_slice(&piece); continue }
        // The stream may stay open after the answer.
        if let Some(message) = events.take(&piece).into_iter().find(|message| is_answer_to(id, message)) { return Ok(message) }
    }
    if is_stream { return events.take(b"\n\n").into_iter().find(|message| is_answer_to(id, message)).ok_or(Trouble::Offline) }
    let message = serde_json::from_slice::<Value>(&whole).ok().filter(|message| message.get("result").or(message.get("error")).is_some_and(Value::is_object));
    message.ok_or(if status.is_server_error() { Trouble::Offline } else { Trouble::Wrong(format!("HTTP {}", status.as_u16())) })
}

async fn send(request: RequestBuilder, id: Option<Value>) -> Result<(Option<Value>, Option<HeaderValue>), Trouble> {
    let answer = request.send().await.map_err(|_| Trouble::Offline)?;
    let header = |name: &str| answer.headers().get(name).cloned();
    let session = header(SESSION);
    match answer.status() {
        StatusCode::UNAUTHORIZED => return Err(Trouble::SignIn(header("www-authenticate").and_then(|said| said.to_str().ok().map(String::from)).unwrap_or_default())),
        StatusCode::FORBIDDEN => return Err(Trouble::Refused),
        status if status.is_redirection() => return Err(Trouble::Wrong("the address sends to another one: use the last one".into())),
        _ => {}
    }
    let Some(id) = id else { return Ok((None, session)) };
    Ok((Some(read_answer(answer, &id).await?), session))
}

impl Carrier for ByAddress {
    fn carry(&mut self, message: &Value, headers: &[(String, String)], within: Duration, stop: &Stop) -> Result<Option<Value>, Trouble> {
        let mut request = client(&self.address).post(self.address.clone()).header("accept", "application/json, text/event-stream").header("content-type", "application/json").body(message.to_string());
        for (name, value) in &self.headers { request = request.header(name, value) }
        for (name, value) in headers { request = request.header(name, value) }
        if let Some(session) = &self.session { request = request.header(SESSION, session) }
        let (answer, session) = wait(&stop.within(within), send(request, message.get("id").cloned()))??;
        if session.is_some() { self.session = session }
        Ok(answer)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_key_never_goes_without_encryption_to_the_internet() {
        for place in ["https://a.com/mcp", "http://localhost:3000/mcp", "http://127.0.0.1/x", "http://[::1]:80/", "http://192.168.0.5:8080/mcp", "http://nas/mcp", "http://box.local/mcp"] { assert!(checked(place).is_ok(), "{place}") }
        for place in ["http://a.com/mcp", "http://8.8.8.8/", "ftp://a.com", "a.com/mcp", "", "https://me:secret@a.com", "file:///C:/x", "http://localhost.evil.com/"] { assert!(checked(place).is_err(), "{place}") }
    }

    #[test]
    fn events_are_read_however_they_are_cut() {
        let stream = ": hello\r\n\r\nevent: message\r\ndata: {\"method\":\"notifications/progress\"}\r\n\r\ndata: {\"id\":1,\r\ndata: \"result\":{\"é\":2}}\r\n\r\n".as_bytes();
        for size in [1, 7, 500] {
            let mut events = Events::default();
            let found: Vec<_> = stream.chunks(size).flat_map(|piece| events.take(piece)).collect();
            assert_eq!(found, [json!({ "method": "notifications/progress" }), json!({ "id": 1, "result": { "é": 2 } })], "{size}");
        }
    }
}
