//! The words of MCP. It changed in July of 2026: there is no greeting nor session any more, and each request says by itself
//! what it is. Most systems still speak as before, so the island speaks both.

use super::{Carrier, Trouble};
use crate::rick::minds::Stop;
use base64::prelude::{Engine, BASE64_STANDARD};
use serde_json::{json, Map, Value};
use std::time::Duration;

const NEW: &str = "2026-07-28";
const OLD: &str = "2025-11-25";
/// The last ones that work as before. An older one had another way of reaching it by address.
const KNOWN_OLD: &[&str] = &["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const OPENS_WITHIN: Duration = Duration::from_secs(15);
/// An old program may not even answer to a word it does not know.
const PROBES_WITHIN: Duration = Duration::from_secs(4);
pub const ACTS_WITHIN: Duration = Duration::from_secs(45);
const MOST_PAGES: usize = 20;
const MOST_TOOLS: usize = 400;

pub struct Session { carrier: Box<dyn Carrier>, last: u64, version: String, pub is_old: bool }

/// What it says of itself. It was not written by the user, so it is only shown and told as such.
#[derive(Debug, Default, PartialEq)]
pub struct Greeting { pub name: String, pub instructions: String }

fn client() -> Value { json!({ "name": "dynamic-island", "title": "Dynamic Island", "version": env!("CARGO_PKG_VERSION") }) }
fn meta() -> Value {
    json!({ "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": client() })
}
fn words_of(error: &Value) -> Trouble {
    Trouble::Wrong(error["message"].as_str().unwrap_or("it refused the request").chars().take(400).collect())
}
fn greeting(result: &Value) -> Greeting {
    let who = if result["serverInfo"].is_object() { &result["serverInfo"] } else { &result["_meta"]["io.modelcontextprotocol/serverInfo"] };
    Greeting { name: who["title"].as_str().or(who["name"].as_str()).unwrap_or_default().into(), instructions: result["instructions"].as_str().unwrap_or_default().into() }
}

/// Only plain letters travel in a header.
fn in_header(value: &str) -> String {
    let is_plain = value.trim() == value && value.bytes().all(|byte| (b' '..=b'~').contains(&byte)) && !value.starts_with("=?base64?");
    if is_plain { value.into() } else { format!("=?base64?{}?=", BASE64_STANDARD.encode(value)) }
}
/// Some fields are wanted in a header too, for what stands between here and there.
fn mirrored(schema: &Value, given: &Value, found: &mut Vec<(String, String)>) {
    for (name, field) in schema["properties"].as_object().into_iter().flatten() {
        let value = &given[name];
        let text = match value { Value::String(text) => text.clone(), Value::Bool(_) | Value::Number(_) => value.to_string(), _ => { mirrored(field, value, found); continue } };
        if let Some(header) = field["x-mcp-header"].as_str() { found.push((format!("Mcp-Param-{header}"), in_header(&text))) }
    }
}

impl Session {
    /// `is_old`: how it was the last time, which is tried first.
    pub fn open(carrier: Box<dyn Carrier>, is_old: bool, stop: &Stop) -> Result<(Self, Greeting), Trouble> {
        let mut session = Session { carrier, last: 0, version: NEW.into(), is_old };
        let first = if is_old { session.greet(stop) } else { session.discover(stop) };
        let greeting = match first {
            // Nobody there, or nobody let in: speaking in another way would not change that.
            Err(trouble @ (Trouble::SignIn(_) | Trouble::Refused | Trouble::Stopped)) => return Err(trouble),
            Err(trouble) => { let other = if is_old { session.discover(stop) } else { session.greet(stop) }; other.map_err(|second| if matches!(second, Trouble::Wrong(_)) && trouble == Trouble::Offline { trouble } else { second })? }
            Ok(greeting) => greeting,
        };
        Ok((session, greeting))
    }

    fn ask(&mut self, method: &str, mut params: Value, more: Vec<(String, String)>, within: Duration, stop: &Stop) -> Result<Value, Trouble> {
        self.last += 1;
        let mut headers = vec![("MCP-Protocol-Version".to_string(), self.version.clone())];
        if self.is_old {
            if method == "initialize" { headers.clear() }
        } else {
            params["_meta"] = meta();
            headers.push(("Mcp-Method".into(), method.into()));
            headers.extend(more);
        }
        let message = json!({ "jsonrpc": "2.0", "id": self.last, "method": method, "params": params });
        let answer = self.carrier.carry(&message, &headers, within, stop)?.ok_or(Trouble::Offline)?;
        if let Some(error) = answer.get("error").filter(|error| error.is_object()) { return Err(words_of(error)) }
        let result = answer["result"].clone();
        if result["resultType"] == "input_required" { return Err(Trouble::Wrong("it asked for something else in the middle, which the island cannot give yet".into())) }
        Ok(result)
    }

    fn discover(&mut self, stop: &Stop) -> Result<Greeting, Trouble> {
        self.is_old = false;
        self.version = NEW.into();
        let result = self.ask("server/discover", json!({}), vec![], PROBES_WITHIN, stop)?;
        if result["supportedVersions"].as_array().is_some_and(|versions| !versions.iter().any(|version| version == NEW)) { return Err(Trouble::Wrong("it speaks another version of MCP".into())) }
        Ok(greeting(&result))
    }

    fn greet(&mut self, stop: &Stop) -> Result<Greeting, Trouble> {
        self.is_old = true;
        let result = self.ask("initialize", json!({ "protocolVersion": OLD, "capabilities": {}, "clientInfo": client() }), vec![], OPENS_WITHIN, stop)?;
        self.version = result["protocolVersion"].as_str().filter(|version| KNOWN_OLD.contains(version)).ok_or(Trouble::Wrong("it speaks another version of MCP".into()))?.into();
        let done = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        self.carrier.carry(&done, &[("MCP-Protocol-Version".into(), self.version.clone())], OPENS_WITHIN, stop)?;
        Ok(greeting(&result))
    }

    pub fn tools(&mut self, stop: &Stop) -> Result<Vec<Value>, Trouble> {
        let (mut tools, mut cursor) = (vec![], Value::Null);
        for _ in 0..MOST_PAGES {
            let page = self.ask("tools/list", if cursor.is_null() { json!({}) } else { json!({ "cursor": cursor }) }, vec![], OPENS_WITHIN, stop)?;
            tools.extend(page["tools"].as_array().cloned().unwrap_or_default());
            cursor = page["nextCursor"].clone();
            if cursor.is_null() || tools.len() >= MOST_TOOLS { break }
        }
        tools.truncate(MOST_TOOLS);
        Ok(tools)
    }

    /// What the tool answered, or why it did not do it, in its own words.
    pub fn call(&mut self, tool: &str, schema: &Value, given: &Map<String, Value>, stop: &Stop) -> Result<Value, Trouble> {
        let mut headers = vec![("Mcp-Name".to_string(), in_header(tool))];
        mirrored(schema, &Value::Object(given.clone()), &mut headers);
        let result = self.ask("tools/call", json!({ "name": tool, "arguments": given }), headers, ACTS_WITHIN, stop)?;
        if result["isError"] == true { return Err(Trouble::Wrong(text_of(&result).chars().take(1000).collect())) }
        Ok(result)
    }
}

/// What is written in a result. Pictures and sounds are left out: Rick has no use for them.
pub fn text_of(result: &Value) -> String {
    let written = result["content"].as_array().into_iter().flatten().filter_map(|piece| piece["text"].as_str().or(piece["resource"]["text"].as_str())).collect::<Vec<_>>().join("\n");
    if written.is_empty() && !result["structuredContent"].is_null() { result["structuredContent"].to_string() } else { written }
}

#[cfg(test)]
mod tests {
    use super::super::fake::{Era, Fake};
    use super::*;

    fn open(era: Era, is_old: bool) -> (Result<(Session, Greeting), Trouble>, Fake) {
        let fake = Fake::new(era);
        (Session::open(Box::new(fake.clone()), is_old, &Stop::default()), fake)
    }

    #[test]
    fn both_ways_of_speaking_are_found_whatever_was_known() {
        for era in [Era::New, Era::Old] {
            for guess in [false, true] {
                let (opened, _) = open(era, guess);
                let (mut session, greeting) = opened.ok().unwrap();
                assert_eq!((session.is_old, greeting.name.as_str()), (era == Era::Old, "Fake"), "{era:?} {guess}");
                assert_eq!(session.tools(&Stop::default()).unwrap().len(), 3);
            }
        }
    }

    #[test]
    fn knowing_how_it_speaks_saves_a_try() {
        let count = |is_old| open(Era::Old, is_old).1.asked().iter().filter(|method| *method == "server/discover").count();
        assert_eq!((count(true), count(false)), (0, 1));
    }

    #[test]
    fn each_request_says_what_it_is_only_when_it_is_new() {
        for era in [Era::New, Era::Old] {
            let (opened, fake) = open(era, era == Era::Old);
            let mut session = opened.ok().unwrap().0;
            session.call("echo", &json!({ "properties": { "place": { "type": "string", "x-mcp-header": "Place" } } }), json!({ "place": "São" }).as_object().unwrap(), &Stop::default()).unwrap();
            let headers = fake.last_headers();
            let of = |name: &str| headers.iter().find(|(known, _)| known == name).map(|(_, value)| value.as_str());
            if era == Era::New { assert_eq!((of("Mcp-Method"), of("Mcp-Name"), of("Mcp-Param-Place")), (Some("tools/call"), Some("echo"), Some("=?base64?U8Ojbw==?="))) }
            else { assert_eq!((of("MCP-Protocol-Version"), of("Mcp-Method")), (Some("2025-06-18"), None)) }
        }
    }

    #[test]
    fn nobody_let_in_is_not_tried_in_another_way() {
        let (opened, fake) = open(Era::Closed, false);
        assert!(matches!(opened, Err(Trouble::SignIn(_))));
        assert_eq!(fake.asked().len(), 1);
    }

    #[test]
    fn a_refusal_comes_with_its_words() {
        let mut session = open(Era::New, false).0.ok().unwrap().0;
        assert_eq!(session.call("breaks", &Value::Null, &Map::new(), &Stop::default()), Err(Trouble::Wrong("no such month".into())));
    }
}
