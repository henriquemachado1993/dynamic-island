//! A system for the tests, that speaks as the new ones or as the old.

use super::{Carrier, Trouble};
use crate::rick::minds::Stop;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use std::time::Duration;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Era { New, Old, Closed }
#[derive(Default)]
struct Told { asked: Vec<String>, headers: Vec<(String, String)> }
#[derive(Clone)]
pub struct Fake { era: Era, told: Arc<Mutex<Told>> }

impl Fake {
    pub fn new(era: Era) -> Self { Fake { era, told: Arc::default() } }
    pub fn asked(&self) -> Vec<String> { self.told.lock().unwrap().asked.clone() }
    pub fn last_headers(&self) -> Vec<(String, String)> { self.told.lock().unwrap().headers.clone() }
}

fn tools(is_second_page: bool) -> Value {
    let record = |operation: &str, fields: Value, needed: Value| { let mut properties = fields; properties["operation"] = json!({ "const": operation }); json!({ "type": "object", "properties": properties, "required": needed, "additionalProperties": false }) };
    if is_second_page { return json!({ "tools": [{ "name": "breaks", "annotations": { "destructiveHint": false }, "inputSchema": { "type": "object" } }] }) }
    json!({ "nextCursor": "2", "tools": [
        { "name": "echo", "description": "Shows the records.", "annotations": { "readOnlyHint": true }, "inputSchema": { "type": "object", "properties": { "place": { "type": "string" } } } },
        { "name": "records", "description": "Creates or deletes a record.", "annotations": { "destructiveHint": true }, "inputSchema": { "type": "object", "anyOf": [
            record("create", json!({ "value": { "type": "number" }, "idempotencyKey": { "type": "string" } }), json!(["operation", "value", "idempotencyKey"])), record("delete", json!({ "id": { "type": "string" } }), json!(["operation", "id"])),
        ] } },
    ] })
}

impl Carrier for Fake {
    fn carry(&mut self, message: &Value, headers: &[(String, String)], _: Duration, _: &Stop) -> Result<Option<Value>, Trouble> {
        let method = message["method"].as_str().unwrap();
        let mut told = self.told.lock().unwrap();
        told.asked.push(method.into());
        told.headers = headers.to_vec();
        if self.era == Era::Closed { return Err(Trouble::SignIn(String::new())) }
        if message.get("id").is_none() { return Ok(None) }
        let is_new = self.era == Era::New;
        let result = match method {
            "server/discover" if is_new => json!({ "supportedVersions": ["2026-07-28"], "_meta": { "io.modelcontextprotocol/serverInfo": { "name": "Fake" } } }),
            "initialize" if !is_new => json!({ "protocolVersion": "2025-06-18", "serverInfo": { "name": "Fake" } }),
            "tools/list" => tools(message["params"]["cursor"] == "2"),
            "tools/call" if message["params"]["name"] == "breaks" => json!({ "isError": true, "content": [{ "type": "text", "text": "no such month" }] }),
            "tools/call" => json!({ "content": [{ "type": "text", "text": json!([{ "id": "r-1", "description": "Lunch", "value": 32 }]).to_string() }] }),
            _ => return Ok(Some(json!({ "id": message["id"], "error": { "code": -32601, "message": "no such method" } }))),
        };
        Ok(Some(json!({ "id": message["id"], "result": result })))
    }
}

/* ---------- a system reached by its address ---------- */

pub struct Asked { pub path: String, headers: Vec<(String, String)>, pub body: String }
impl Asked {
    pub fn header(&self, name: &str) -> Option<&str> { self.headers.iter().find(|(known, _)| known.eq_ignore_ascii_case(name)).map(|(_, value)| value.as_str()) }
}
/// Answers on this computer until the tests end. Returns where: "http://127.0.0.1:1234".
pub fn serve(answer: impl Fn(&Asked, &str) -> (u16, Value) + Send + Sync + 'static) -> String {
    use std::io::{BufRead, BufReader, Read, Write};
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let (own, answer) = (origin.clone(), Arc::new(answer));
    std::thread::spawn(move || for mut stream in listener.incoming().flatten() {
        let (origin, answer) = (own.clone(), answer.clone());
        std::thread::spawn(move || {
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut line = String::new();
            reader.read_line(&mut line).ok()?;
            let path = line.split(' ').nth(1)?.to_string();
            let mut headers = vec![];
            loop { let mut line = String::new(); reader.read_line(&mut line).ok()?; let Some((name, value)) = line.trim().split_once(':') else { break }; headers.push((name.to_string(), value.trim().to_string())) }
            let mut asked = Asked { path, headers, body: String::new() };
            let mut body = vec![0; asked.header("content-length").and_then(|size| size.parse().ok()).unwrap_or(0)];
            reader.read_exact(&mut body).ok()?;
            asked.body = String::from_utf8(body).ok()?;
            let (status, told) = answer(&asked, &origin);
            // 0 is a system that goes away in the middle.
            if status == 0 { return None }
            let told = if told.is_null() { String::new() } else { told.to_string() };
            stream.write_all(format!("HTTP/1.1 {status} x\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{told}", told.len()).as_bytes()).ok()
        });
    });
    origin
}
pub fn answer_as_old(body: &str) -> Value {
    Fake::new(Era::Old).carry(&serde_json::from_str(body).unwrap(), &[], Duration::ZERO, &Stop::default()).unwrap().unwrap_or(Value::Null)
}
