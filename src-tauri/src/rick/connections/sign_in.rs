//! Signing in to a system through the browser. The user does it in the page of the system itself: the island sees neither
//! the password nor the code of the second step, only the permission that comes back at the end.

use super::by_address::{checked, client};
use super::hub::open;
use super::vault::{self, Access, SignedIn};
use super::{Connection, Trouble};
use crate::random::random_bytes;
use crate::rick::minds::web::wait;
use crate::rick::minds::Stop;
use base64::prelude::{Engine, BASE64_URL_SAFE_NO_PAD};
use reqwest::{RequestBuilder, Url};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::time::Duration;

const ANSWERS_WITHIN: Duration = Duration::from_secs(20);
const LOOKS_EVERY: Duration = Duration::from_millis(100);
const LARGEST: usize = 512 * 1024;

fn wrong(words: &str) -> Trouble { Trouble::Wrong(words.into()) }
fn ask(request: RequestBuilder, stop: &Stop) -> Result<Value, Trouble> {
    let work = async move {
        let answer = request.header("accept", "application/json").send().await.map_err(|_| Trouble::Offline)?;
        let status = answer.status();
        let text = answer.text().await.map_err(|_| Trouble::Offline)?;
        let told: Value = if text.len() > LARGEST { Value::Null } else { serde_json::from_str(&text).unwrap_or_default() };
        if status.is_success() && told.is_object() { return Ok(told) }
        Err(Trouble::Wrong(told["error_description"].as_str().or(told["error"].as_str()).map_or_else(|| format!("HTTP {}", status.as_u16()), |words| words.chars().take(300).collect())))
    };
    wait(&stop.within(ANSWERS_WITHIN), work)?
}
fn get(address: &str, stop: &Stop) -> Result<Value, Trouble> { let url = checked(address)?; ask(client(&url).get(url), stop) }
fn in_form(pairs: &[(&str, &str)]) -> String {
    let mut url = Url::parse("http://form").unwrap();
    url.query_pairs_mut().extend_pairs(pairs.iter().filter(|(_, value)| !value.is_empty()));
    url.query().unwrap_or_default().into()
}
fn post_form(address: &str, pairs: &[(&str, &str)], stop: &Stop) -> Result<Value, Trouble> {
    let url = checked(address)?;
    ask(client(&url).post(url).header("content-type", "application/x-www-form-urlencoded").body(in_form(pairs)), stop)
}

/// `scope="a b"` in what it said when it did not let us in.
fn said_in<'a>(challenge: &'a str, name: &str) -> Option<&'a str> {
    let (_, rest) = challenge.split_once(&format!("{name}="))?;
    match rest.strip_prefix('"') { Some(rest) => rest.split('"').next(), None => rest.split([',', ' ']).next() }.filter(|value| !value.is_empty())
}
/// "https://a.com/x" with `well-known` between the place and the path, and then without the path.
fn known_places(address: &Url, name: &str) -> Vec<String> {
    let (origin, path) = (address.origin().ascii_serialization(), address.path().trim_end_matches('/'));
    let mut places = vec![format!("{origin}/.well-known/{name}{path}")];
    if !path.is_empty() { places.push(format!("{origin}/.well-known/{name}")) }
    places
}

/// Where to sign in, and for what.
struct Desk { issuer: String, sign_in_at: String, ask_at: String, register_at: String, must_say_issuer: bool, scope: String, resource: String }

fn find_desk(address: &Url, challenge: &str, stop: &Stop) -> Result<Desk, Trouble> {
    let told_by = said_in(challenge, "resource_metadata").map(String::from);
    let about = told_by.into_iter().chain(known_places(address, "oauth-protected-resource")).find_map(|place| get(&place, stop).ok()).unwrap_or_default();
    let resource = about["resource"].as_str().unwrap_or(address.as_str()).to_string();
    // A permission for another system is not ours to ask for.
    if checked(&resource)?.origin() != address.origin() { return Err(wrong("it asked to sign in to another system")) }
    let origin = address.origin().ascii_serialization();
    let issuer = about["authorization_servers"][0].as_str().unwrap_or(&origin).to_string();
    let issuer_url = checked(&issuer)?;
    let mut places = [known_places(&issuer_url, "oauth-authorization-server")[0].clone(), known_places(&issuer_url, "openid-configuration")[0].clone()].to_vec();
    places.push(format!("{}/.well-known/openid-configuration", issuer.trim_end_matches('/')));
    let desk = places.iter().find_map(|place| get(place, stop).ok()).ok_or(wrong("it does not say where to sign in. Use a key"))?;
    let of = |name: &str| desk[name].as_str().unwrap_or_default().to_string();
    if of("issuer").trim_end_matches('/') != issuer.trim_end_matches('/') { return Err(wrong("who signs in is not who it said")) }
    if !desk["code_challenge_methods_supported"].as_array().is_some_and(|ways| ways.iter().any(|way| way == "S256")) { return Err(wrong("its way of signing in is not safe enough")) }
    let all = |scopes: &Value| scopes.as_array().map(|scopes| scopes.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" ")).unwrap_or_default();
    let scope = said_in(challenge, "scope").map_or_else(|| all(&about["scopes_supported"]), String::from);
    Ok(Desk { issuer: of("issuer"), sign_in_at: of("authorization_endpoint"), ask_at: of("token_endpoint"), register_at: of("registration_endpoint"), must_say_issuer: desk["authorization_response_iss_parameter_supported"] == true, scope, resource })
}

fn register(desk: &Desk, back_to: &str, stop: &Stop) -> Result<(String, String), Trouble> {
    if desk.register_at.is_empty() { return Err(wrong("it does not accept new programs by itself. Use a key")) }
    let url = checked(&desk.register_at)?;
    let me = json!({ "client_name": "Dynamic Island", "application_type": "native", "redirect_uris": [back_to], "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"], "token_endpoint_auth_method": "none", "scope": desk.scope });
    let told = ask(client(&url).post(url).header("content-type", "application/json").body(me.to_string()), stop)?;
    let id = told["client_id"].as_str().ok_or(wrong("it did not accept the island"))?;
    Ok((id.into(), told["client_secret"].as_str().unwrap_or_default().into()))
}

/// What came back to this computer: the code, or why there is none. Anything not asked for is left aside.
fn read_return(path: &str, state: &str, desk: &Desk) -> Option<Result<String, Trouble>> {
    let url = Url::parse("http://127.0.0.1").unwrap().join(path).ok().filter(|url| url.path() == "/callback")?;
    let of = |wanted: &str| url.query_pairs().find(|(name, _)| name == wanted).map(|(_, value)| value.into_owned());
    if of("state").as_deref() != Some(state) { return None }
    match of("iss") {
        Some(issuer) if issuer != desk.issuer => return Some(Err(wrong("the answer came from another place"))),
        None if desk.must_say_issuer => return Some(Err(wrong("the answer came from another place"))),
        _ => {}
    }
    Some(of("code").ok_or_else(|| if of("error").as_deref() == Some("access_denied") { Trouble::Refused } else { Trouble::Wrong(of("error_description").or(of("error")).unwrap_or_default().chars().take(300).collect()) }))
}
fn page(words: &str) -> String {
    let words = words.replace('&', "&amp;").replace('<', "&lt;");
    format!("<!doctype html><meta charset=utf-8><title>Dynamic Island</title><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:20px 'Segoe UI',sans-serif\"><p>{words}")
}
fn wait_for_return(listener: &TcpListener, state: &str, desk: &Desk, words: &str, stop: &Stop) -> Result<String, Trouble> {
    listener.set_nonblocking(true).map_err(|_| Trouble::Offline)?;
    loop {
        if let Some(reason) = stop.reason() { return Err(reason.into()) }
        let Ok((mut browser, _)) = listener.accept() else { std::thread::sleep(LOOKS_EVERY); continue };
        let _ = (browser.set_nonblocking(false), browser.set_read_timeout(Some(Duration::from_secs(3))));
        let mut line = String::new();
        if BufReader::new(&browser).read_line(&mut line).is_err() { continue }
        let answer = line.strip_prefix("GET ").and_then(|rest| rest.split(' ').next()).and_then(|path| read_return(path, state, desk));
        let (status, body) = if answer.is_some() { ("200 OK", page(words)) } else { ("404 Not Found", String::new()) };
        let _ = browser.write_all(format!("HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes());
        if let Some(answer) = answer { return answer }
    }
}

fn kept(told: &Value, before: SignedIn) -> Result<SignedIn, Trouble> {
    let token = told["access_token"].as_str().filter(|token| !token.is_empty()).ok_or(wrong("it gave no permission"))?;
    Ok(SignedIn { token: token.into(), refresh: told["refresh_token"].as_str().map_or(before.refresh, String::from), ..before })
}

/// `show` opens the browser, and `words` is what the page there says at the end.
pub fn sign_in(connection: &Connection, words: &str, show: impl Fn(&str), stop: &Stop) -> Result<(), Trouble> {
    vault::forget(&connection.id);
    let challenge = match open(connection, stop) { Ok(_) => return Ok(()), Err(Trouble::SignIn(challenge)) => challenge, Err(trouble) => return Err(trouble) };
    let desk = find_desk(&checked(&connection.place)?, &challenge, stop)?;
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|_| Trouble::Offline)?;
    let back_to = format!("http://127.0.0.1:{}/callback", listener.local_addr().map_err(|_| Trouble::Offline)?.port());
    let (client, client_secret) = register(&desk, &back_to, stop)?;
    // Only who began this can end it, even if someone reads the code on the way back.
    let (state, proof) = (BASE64_URL_SAFE_NO_PAD.encode(random_bytes::<24>()), BASE64_URL_SAFE_NO_PAD.encode(random_bytes::<48>()));
    let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(proof.as_bytes()));
    let mut place = checked(&desk.sign_in_at)?;
    place.query_pairs_mut().extend_pairs([("response_type", "code"), ("client_id", &client), ("redirect_uri", &back_to), ("state", &state), ("code_challenge", &challenge), ("code_challenge_method", "S256"), ("resource", &desk.resource), ("scope", &desk.scope)].into_iter().filter(|(_, value)| !value.is_empty()));
    show(place.as_str());
    let code = wait_for_return(&listener, &state, &desk, words, stop)?;
    let told = post_form(&desk.ask_at, &[("grant_type", "authorization_code"), ("code", &code), ("redirect_uri", &back_to), ("client_id", &client), ("client_secret", &client_secret), ("code_verifier", &proof), ("resource", &desk.resource)], stop)?;
    let signed = kept(&told, SignedIn { ask_at: desk.ask_at, client, client_secret, resource: desk.resource, ..Default::default() })?;
    if vault::keep(&connection.id, &Access { signed_in: Some(signed), ..Default::default() }) { Ok(()) } else { Err(wrong("Windows did not keep it")) }
}

/// The same permission for some more time, when the system gave a way to ask for it.
pub fn renew(access: &Access, stop: &Stop) -> Option<Access> {
    let before = access.signed_in.clone().filter(|signed| !signed.refresh.is_empty())?;
    let told = post_form(&before.ask_at, &[("grant_type", "refresh_token"), ("refresh_token", &before.refresh), ("client_id", &before.client), ("client_secret", &before.client_secret), ("resource", &before.resource)], stop).ok()?;
    Some(Access { signed_in: Some(kept(&told, before).ok()?), ..access.clone() })
}

#[cfg(test)]
mod tests {
    use super::super::fake::{serve, Asked};
    use super::super::{hub, Way};
    use super::*;
    use std::sync::{Arc, Mutex};

    fn desk() -> Desk { Desk { issuer: "https://a.com".into(), sign_in_at: String::new(), ask_at: String::new(), register_at: String::new(), must_say_issuer: false, scope: String::new(), resource: String::new() } }

    #[test]
    fn only_the_answer_that_was_asked_for_is_taken() {
        let read = |path: &str| read_return(path, "s1", &desk());
        assert_eq!(read("/callback?code=c%201&state=s1"), Some(Ok("c 1".into())));
        assert_eq!(read("/callback?code=c&state=s1&iss=https%3A%2F%2Fa.com"), Some(Ok("c".into())));
        for path in ["/callback?code=c&state=other", "/callback?code=c", "/other?code=c&state=s1", "/favicon.ico"] { assert_eq!(read(path), None, "{path}") }
        assert!(matches!(read("/callback?code=c&state=s1&iss=https://evil.com"), Some(Err(Trouble::Wrong(_)))));
        assert!(matches!(read_return("/callback?code=c&state=s1", "s1", &Desk { must_say_issuer: true, ..desk() }), Some(Err(_))));
        assert_eq!(read("/callback?error=access_denied&state=s1"), Some(Err(Trouble::Refused)));
    }

    #[test]
    fn the_places_to_look_follow_the_rules() {
        assert_eq!(said_in(r#"Bearer resource_metadata="https://a.com/x", scope="a b""#, "scope"), Some("a b"));
        assert_eq!(said_in("Bearer", "scope"), None);
        let places = |address: &str| known_places(&Url::parse(address).unwrap(), "it");
        assert_eq!(places("https://a.com/v1/mcp"), ["https://a.com/.well-known/it/v1/mcp", "https://a.com/.well-known/it"]);
        assert_eq!(places("https://a.com"), ["https://a.com/.well-known/it"]);
    }

    /// From nothing to being let in, and in again after the permission ran out, against a system on this computer.
    #[test]
    fn signs_in_through_the_browser_and_renews_by_itself() {
        let (valid, asked_for) = (Arc::new(Mutex::new("none".to_string())), Arc::new(Mutex::new(vec![])));
        let (now, log) = (valid.clone(), asked_for.clone());
        let address = serve(move |asked: &Asked, origin: &str| match asked.path.as_str() {
            "/.well-known/oauth-protected-resource/mcp" => (200, json!({ "resource": format!("{origin}/mcp"), "authorization_servers": [origin], "scopes_supported": ["read", "write"] })),
            "/.well-known/oauth-authorization-server" => (200, json!({ "issuer": origin, "authorization_endpoint": format!("{origin}/sign"), "token_endpoint": format!("{origin}/token"), "registration_endpoint": format!("{origin}/register"), "code_challenge_methods_supported": ["S256"] })),
            "/register" => (201, json!({ "client_id": "island-1" })),
            "/token" => { log.lock().unwrap().push(asked.body.clone()); let token = format!("t{}", log.lock().unwrap().len()); *now.lock().unwrap() = token.clone(); (200, json!({ "access_token": token, "refresh_token": "r1" })) }
            "/mcp" if asked.header("authorization") != Some(format!("Bearer {}", now.lock().unwrap()).as_str()) => (401, json!({ "error": "sign in" })),
            "/mcp" => (200, super::super::fake::answer_as_old(&asked.body)),
            _ => (404, json!({})),
        });
        let connection = Connection { id: format!("sign-in-{}", std::process::id()), name: "x".into(), way: Way::Address, place: format!("{address}/mcp"), is_old: true, notes: String::new(), is_only_here: false, is_trusted: false, uses: vec![] };
        let stop = Stop::default();
        // The browser: the user says yes, and it comes back with the code.
        let browse = |place: &str| {
            let place = Url::parse(place).unwrap();
            let of = |wanted: &str| place.query_pairs().find(|(name, _)| name == wanted).unwrap().1.into_owned();
            assert_eq!((of("scope").as_str(), of("client_id").as_str(), of("resource").as_str()), ("read write", "island-1", format!("{address}/mcp").as_str()));
            let back = format!("{}?code=c1&state={}", of("redirect_uri"), of("state"));
            std::thread::spawn(move || { let url = Url::parse(&back).unwrap(); let _ = wait(&Stop::default(), async move { client(&url).get(url).send().await.is_ok() }); });
        };
        assert_eq!(sign_in(&connection, "Done", browse, &stop), Ok(()));
        assert!(hub::open(&connection, &stop).is_ok());
        assert!(asked_for.lock().unwrap()[0].contains("code_verifier=") && asked_for.lock().unwrap()[0].contains("code=c1"));
        *valid.lock().unwrap() = "ran out".into();
        assert!(hub::open(&connection, &stop).is_ok());
        assert!(asked_for.lock().unwrap()[1].contains("grant_type=refresh_token") && asked_for.lock().unwrap()[1].contains("refresh_token=r1"));
        vault::forget(&connection.id);
    }
}
