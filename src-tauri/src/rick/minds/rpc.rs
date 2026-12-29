//! JSON-RPC with a program that stays open: Codex and the agents that speak ACP, such as Copilot, differ only in the
//! names of what they are asked.

use super::line_program::LineProgram;
use super::{trouble, Fail, Stop};
use serde_json::{json, Value};
use std::process::Command;

pub struct Rpc { program: LineProgram, last: u64 }

/// What came from the other side while waiting.
pub enum Heard { News { method: String, params: Value }, Answer(Result<Value, Value>) }

/// The program asks for things too. Rick gives none, and asking for leave to act ends the conversation.
const ACTING: &[&str] = &["permission", "approval", "terminal", "fs/", "tool"];
fn is_acting(method: &str) -> bool {
    let method = method.to_lowercase();
    ACTING.iter().any(|word| method.contains(word))
}
fn refusal(request: &Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": request["id"], "error": { "code": -32601, "message": "not available" } })
}

impl Rpc {
    pub fn start(command: Command) -> Result<Self, Fail> {
        Ok(Rpc { program: LineProgram::start(command)?, last: 0 })
    }
    /// Not for Rick: what it takes counts as the island.
    pub fn of_the_island(command: Command) -> Result<Self, Fail> {
        Ok(Rpc { program: LineProgram::of_the_island(command)?, last: 0 })
    }

    pub fn tell(&mut self, method: &str) -> Result<(), Fail> {
        self.program.write(&json!({ "jsonrpc": "2.0", "method": method }))
    }

    pub fn send(&mut self, method: &str, params: Value) -> Result<u64, Fail> {
        self.last += 1;
        self.program.write(&json!({ "jsonrpc": "2.0", "id": self.last, "method": method, "params": params }))?;
        Ok(self.last)
    }

    /// Goes on hearing until `pick` has what it wants. `sent` is the request whose answer counts.
    pub fn hear<T>(&mut self, sent: u64, stop: &Stop, mut pick: impl FnMut(Heard) -> Option<Result<T, Fail>>) -> Result<T, Fail> {
        loop {
            let line = self.program.wait_for(stop, Some)?;
            let heard = match line["method"].as_str() {
                Some(method) if !line["id"].is_null() => {
                    self.program.write(&refusal(&line))?;
                    if is_acting(method) { trouble::note(&format!("it asked for {method}")); return Err(Fail::Meddled) }
                    continue;
                }
                Some(method) => Heard::News { method: method.into(), params: line["params"].clone() },
                None if line["id"] == sent => Heard::Answer(match line.get("error") { Some(error) => Err(error.clone()), None => Ok(line["result"].clone()) }),
                None => continue,
            };
            if let Some(found) = pick(heard) { return found }
        }
    }

    /// Asks and waits for the answer, whatever else is said meanwhile.
    pub fn ask(&mut self, method: &str, params: Value, stop: &Stop, why: impl Fn(&Value) -> Fail) -> Result<Value, Fail> {
        let sent = self.send(method, params)?;
        self.hear(sent, stop, |heard| match heard { Heard::Answer(answer) => Some(answer.map_err(|error| { trouble::note(&error.to_string()); why(&error) })), Heard::News { .. } => None })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_the_program_asks_for_is_refused() {
        let refused = refusal(&json!({ "id": 7, "method": "session/request_permission" }));
        assert!(["session/request_permission", "item/commandExecution/requestApproval", "fs/read_text_file", "terminal/create"].iter().all(|method| is_acting(method)));
        assert!(!is_acting("x.ai/session/info"));
        assert_eq!((refused["id"].as_u64(), refused["error"]["code"].as_i64()), (Some(7), Some(-32601)));
    }
}
