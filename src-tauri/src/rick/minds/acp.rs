//! A conversation in the Agent Client Protocol, which Copilot and Grok speak. Rick offers no tools, folders or
//! terminal to the other side, and any news of a tool ends the conversation.

use super::rpc::{Heard, Rpc};
use super::{json_in, trouble, Fail, Mind, Rules, Stop};
use serde_json::{json, Value};
use std::path::Path;
use std::process::Command;

const TOOL_NEWS: &[&str] = &["tool_call", "tool_call_update"];

pub struct Acp {
    rpc: Rpc,
    pub session: String,
    /// Goes with the first request, because the protocol has no place for it.
    rules: String,
}

/// The rules for an AI that takes no schema: it is told the form of the answer, and the catalog checks it.
pub fn written(rules: &Rules) -> String {
    format!("{} Answer every request only with JSON of this schema, with no other text: {}\n", rules.system, rules.schema)
}

fn why(error: &Value) -> Fail {
    let text = error.to_string().to_lowercase();
    let says = |words: &[&str]| words.iter().any(|word| text.contains(word));
    if says(&["authentic", "-32000", "unauthorized", "sign in", "log in"]) { Fail::SignedOut }
    else if says(&["quota", "limit", "premium", "credits"]) { Fail::Limit }
    else if says(&["model"]) { Fail::Missing }
    else { Fail::Offline }
}

impl Acp {
    pub fn open(command: Command, folder: &Path, rules: &Rules) -> Result<Self, Fail> {
        let (mut rpc, stop) = (Rpc::start(command)?, Stop::default());
        rpc.ask("initialize", json!({ "protocolVersion": 1, "clientCapabilities": {} }), &stop, why)?;
        let started = rpc.ask("session/new", json!({ "cwd": folder, "mcpServers": [] }), &stop, why)?;
        let session = started["sessionId"].as_str().ok_or(Fail::Offline)?.to_string();
        Ok(Acp { rpc, session, rules: written(rules) })
    }
}

impl Mind for Acp {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        let prompt = std::mem::take(&mut self.rules) + text;
        let sent = self.rpc.send("session/prompt", json!({ "sessionId": self.session, "prompt": [{ "type": "text", "text": prompt }] }))?;
        let mut said = String::new();
        self.rpc.hear(sent, stop, |heard| match heard {
            Heard::Answer(answer) => Some(answer.map(|_| ()).map_err(|error| why(&error))),
            Heard::News { params, .. } => {
                let update = &params["update"];
                match update["sessionUpdate"].as_str().unwrap_or_default() {
                    "agent_message_chunk" => { stop.is_writing(); said += update["content"]["text"].as_str().unwrap_or_default() }
                    news if TOOL_NEWS.contains(&news) => { trouble::note(&format!("it used the tool {}", update["title"])); return Some(Err(Fail::Meddled)) }
                    _ => {}
                }
                None
            }
        })?;
        Ok(json_in(&said))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failure_says_why() {
        for (message, fail) in [("Authentication required", Fail::SignedOut), ("You have exceeded your premium request quota", Fail::Limit), ("Model \"x\" is not available", Fail::Missing), ("socket closed", Fail::Offline)] {
            assert_eq!(why(&json!({ "code": 1, "message": message })), fail, "{message}");
        }
    }
}
