//! Models that run on this computer, through Ollama. Nothing said to them leaves it.

use super::{json_in, Fail, Maker, Mind, Rules, Stop};
use serde_json::{json, Value};
use std::io::{ErrorKind, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;

pub const MAKER: Maker = Maker { id: "ollama", is_local: true, open, is_proven: true, needs_key: false, program: || crate::installed::find_program(&["ollama.exe"]), models };
const ADDRESS: ([u8; 4], u16) = ([127, 0, 0, 1], 11434);
const CONNECTS_IN: Duration = Duration::from_millis(400);
const LOOKS_EVERY: Duration = Duration::from_millis(100);
/// The model leaves the graphics card soon after the conversation does.
const STAYS_LOADED: &str = "5m";
/// How long to wait before each new try. Loading the model again takes some seconds.
const COMES_BACK_IN: [Duration; 2] = [Duration::from_secs(1), Duration::from_secs(4)];
/// Showing what it takes must not wait for one that is stuck.
const ANSWERS_WITHIN: Duration = Duration::from_secs(1);
const FITS_IN: u64 = 6_000_000_000;

pub fn connect() -> Option<TcpStream> {
    TcpStream::connect_timeout(&SocketAddr::from(ADDRESS), CONNECTS_IN).ok()
}
pub fn is_running() -> bool {
    connect().is_some()
}

/// HTTP 1.0, so the answer comes whole and ends when the connection does.
fn call(method: &str, path: &str, body: &str, stop: &Stop) -> Result<Value, Fail> {
    let mut stream = connect().ok_or(Fail::Offline)?;
    stream.set_read_timeout(Some(LOOKS_EVERY)).map_err(|_| Fail::Offline)?;
    let head = format!("{method} {path} HTTP/1.0\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n", body.len());
    stream.write_all(head.as_bytes()).and_then(|()| stream.write_all(body.as_bytes())).map_err(|_| Fail::Offline)?;
    let (mut answer, mut piece) = (Vec::new(), [0; 8192]);
    loop {
        // Closing the connection is also how Ollama knows to stop working on it.
        if let Some(reason) = stop.reason() { return Err(reason) }
        match stream.read(&mut piece) {
            Ok(0) => break,
            Ok(size) => answer.extend_from_slice(&piece[..size]),
            Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted) => {}
            Err(_) => return Err(Fail::Offline),
        }
    }
    read_response(&String::from_utf8_lossy(&answer))
}
fn read_response(response: &str) -> Result<Value, Fail> {
    let (head, body) = response.split_once("\r\n\r\n").ok_or(Fail::Offline)?;
    match head.split(' ').nth(1) {
        Some("200") => serde_json::from_str(body).map_err(|_| Fail::Format),
        // The model was deleted, or never downloaded.
        Some("404") => Err(Fail::Missing),
        _ => Err(Fail::Offline),
    }
}

/// Those that write, and that run here: the ones of its cloud have a `remote_host`. The first is the usual one: the
/// biggest that an ordinary graphics card holds, because one that does not fit takes a minute to answer.
fn usable(tags: &Value) -> Vec<String> {
    let mut models: Vec<_> = tags["models"].as_array().map(|models| models.iter().collect()).unwrap_or_default();
    models.sort_by_key(|model| { let size = model["size"].as_u64().unwrap_or_default(); if size <= FITS_IN { (0, FITS_IN - size) } else { (1, size) } });
    models.into_iter().filter(|model| model["remote_host"].as_str().unwrap_or_default().is_empty()).filter_map(|model| model["name"].as_str())
        .filter(|name| !name.contains("embed") && !name.ends_with("cloud")).map(String::from).collect()
}
pub fn models() -> Vec<String> {
    call("GET", "/api/tags", "", &Stop::default()).map(|tags| usable(&tags)).unwrap_or_default()
}

/// Loading takes most of the first answer, so it starts as soon as the conversation opens.
fn load(model: String) {
    *IN_USE.lock().unwrap() = Some(model.clone());
    std::thread::spawn(move || call("POST", "/api/chat", &json!({ "model": model, "messages": [], "keep_alive": STAYS_LOADED, "options": { "num_ctx": ROOM } }).to_string(), &Stop::default()));
}

/// The last model Rick opened. Others in the memory belong to other programs of the user.
static IN_USE: Mutex<Option<String>> = Mutex::new(None);
pub struct Loaded { pub name: String, pub card_memory: u64 }

fn find_loaded(running: &Value, model: &str) -> Option<Loaded> {
    let found = running["models"].as_array()?.iter().find(|one| one["name"] == model)?;
    Some(Loaded { name: model.into(), card_memory: found["size_vram"].as_u64().unwrap_or_default() })
}
/// His model, while it is in the memory. Nothing is asked before he opens one.
pub fn loaded() -> Option<Loaded> {
    let model = IN_USE.lock().unwrap().clone()?;
    find_loaded(&call("GET", "/api/ps", "", &Stop::lasting(ANSWERS_WITHIN)).ok()?, &model)
}
/// Loading it again takes some seconds, in the next request.
pub fn unload() -> bool {
    let Some(model) = IN_USE.lock().unwrap().clone() else { return false };
    call("POST", "/api/generate", &json!({ "model": model, "keep_alive": 0 }).to_string(), &Stop::lasting(COMES_BACK_IN[1])).is_ok()
}

/// Changing how much text fits loads the model again, so it is the same everywhere.
const ROOM: u32 = 8192;
/// Past its room, Ollama drops the oldest messages and says nothing. Measured: from about 7400 on, an instruction given at
/// the start is no longer followed. What is left here is for one more request with what it brings.
const FULL_AT: u64 = ROOM as u64 * 3 / 4;
/// `taken`: how much of the room the last answer took, in tokens, as Ollama counted it.
struct Ollama { model: String, schema: Value, messages: Vec<Value>, taken: u64 }
fn taken_in(answer: &Value) -> u64 { ["prompt_eval_count", "eval_count"].iter().filter_map(|part| answer[part].as_u64()).sum() }

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    if !is_running() { return Err(Fail::Offline) }
    let usable = models();
    // One picked before and gone since is not changed for another behind the user's back.
    let model = if model.is_empty() { usable.first() } else { usable.iter().find(|name| *name == model) }.ok_or(Fail::Missing)?;
    load(model.clone());
    Ok(Box::new(Ollama { model: model.clone(), schema: rules.schema.clone(), messages: vec![json!({ "role": "system", "content": rules.system })], taken: 0 }))
}

impl Ollama {
    fn ask(&self, format: &Value, stop: &Stop) -> Result<Value, Fail> {
        let body = json!({ "model": self.model, "messages": self.messages, "format": format, "stream": false, "think": false, "keep_alive": STAYS_LOADED, "options": { "temperature": 0, "num_ctx": ROOM } });
        call("POST", "/api/chat", &body.to_string(), stop)
    }
}
impl Mind for Ollama {
    fn keeps_its_place(&self) -> bool { true }
    fn is_full(&self) -> bool { self.taken >= FULL_AT }
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        self.messages.push(json!({ "role": "user", "content": text }));
        // The server of Ollama ends by itself now and then, on the graphics card or on the form of the answer. It comes
        // back soon, and then any JSON will do: the catalog checks it the same way.
        let again = |fail: Fail, wait: &Duration| if fail == Fail::Offline { std::thread::sleep(*wait); self.ask(&json!("json"), stop) } else { Err(fail) };
        let answer = COMES_BACK_IN.iter().fold(self.ask(&self.schema, stop), |answer, wait| answer.or_else(|fail| again(fail, wait))).inspect_err(|_| { self.messages.pop(); })?;
        self.taken = taken_in(&answer);
        let said = answer["message"]["content"].as_str().unwrap_or_default();
        self.messages.push(json!({ "role": "assistant", "content": said }));
        // What is not JSON goes back to the loop as a wrong answer, which gives it one more chance.
        Ok(json_in(said))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_models_that_write_and_stay_here_are_offered() {
        let tags = json!({ "models": [{ "name": "huge", "size": 17_000_000_000u64 }, { "name": "small", "size": 2_000_000_000u64 }, { "name": "qwen3:8b", "size": 5_200_000_000u64 }, { "name": "embeddinggemma:latest" }, { "name": "gpt-oss:120b-cloud" }, { "name": "big", "remote_host": "https://ollama.com" }] });
        assert_eq!(usable(&tags), ["qwen3:8b", "small", "huge"]);
        assert!(usable(&json!({})).is_empty());
    }

    #[test]
    fn it_is_full_before_ollama_drops_the_beginning() {
        let with = |answer: Value| Ollama { model: String::new(), schema: Value::Null, messages: vec![], taken: taken_in(&answer) }.is_full();
        assert_eq!([with(json!({ "prompt_eval_count": 6100, "eval_count": 20 })), with(json!({ "prompt_eval_count": 6100, "eval_count": 60 })), with(json!({}))], [false, true, false]);
    }

    #[test]
    fn only_the_model_of_rick_is_his() {
        let running = json!({ "models": [{ "name": "other", "size_vram": 9 }, { "name": "qwen3:8b", "size_vram": 5 }] });
        assert_eq!(find_loaded(&running, "qwen3:8b").map(|model| model.card_memory), Some(5));
        assert!(find_loaded(&running, "gone").is_none() && find_loaded(&json!({}), "qwen3:8b").is_none());
    }

    #[test]
    fn the_answer_is_what_comes_after_the_head() {
        assert_eq!(read_response("HTTP/1.0 200 OK\r\nA: b\r\n\r\n{\"a\":1}"), Ok(json!({ "a": 1 })));
        assert_eq!(read_response("HTTP/1.0 404 Not Found\r\n\r\n{}"), Err(Fail::Missing));
        assert_eq!(read_response(""), Err(Fail::Offline));
    }
}
