//! Claude Code, the user's own, with none of its tools: it only answers. `--restricted` leaves the hooks, plugins and
//! settings of the user out and keeps the sign-in.

use super::line_program::LineProgram;
use super::{Fail, Maker, Mind, Rules, Stop};
use crate::claude::{command, find_cli};
use serde_json::{json, Value};

pub const MAKER: Maker = Maker { id: "claude", is_local: false, open, is_proven: true, needs_key: false, program: find_cli, models: || ["sonnet", "haiku", "opus"].map(String::from).to_vec() };
/// Quick enough to talk to. The usual one of the user may be the slowest.
const USUAL_MODEL: &str = "sonnet";

struct Claude(LineProgram);

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let schema = rules.schema.to_string();
    let command = command(&[
        "-p", "--restricted", "--strict-mcp-config", "--tools", "", "--disable-slash-commands", "--no-session-persistence", "--effort", "low", "--verbose", "--include-partial-messages",
        "--input-format", "stream-json", "--output-format", "stream-json", "--model", if model.is_empty() { USUAL_MODEL } else { model }, "--system-prompt", &rules.system, "--json-schema", &schema,
    ]).ok_or(Fail::Missing)?;
    Ok(Box::new(Claude(LineProgram::start(command)?)))
}

/// What a result line means. The CLI explains its errors in English.
fn read_result(line: &Value) -> Result<Value, Fail> {
    if let Some(answer) = line.get("structured_output").filter(|answer| answer.is_object()) { return Ok(answer.clone()) }
    let text = line["result"].as_str().unwrap_or_default().to_lowercase();
    let says = |words: &[&str]| words.iter().any(|word| text.contains(word));
    Err(if says(&["/login", "not logged in", "authenticat", "oauth"]) { Fail::SignedOut }
        else if says(&["limit", "credit balance"]) { Fail::Limit }
        else if says(&["connect", "network", "overloaded", "api error"]) { Fail::Offline }
        else { Fail::Format })
}

impl Mind for Claude {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        self.0.write(&json!({ "type": "user", "message": { "role": "user", "content": text } }))?;
        self.0.wait_for(stop, |line| { if line["type"] == "stream_event" { stop.is_writing() } (line["type"] == "result").then(|| read_result(&line)) })?
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failure_says_why() {
        for (text, fail) in [("Not logged in · Please run /login", Fail::SignedOut), ("You've hit your limit · resets 3pm", Fail::Limit), ("API Error: Connection error.", Fail::Offline), ("hm", Fail::Format)] {
            assert_eq!(read_result(&json!({ "type": "result", "is_error": true, "result": text })), Err(fail), "{text}");
        }
        assert_eq!(read_result(&json!({ "result": "", "structured_output": { "say": "ok" } })), Ok(json!({ "say": "ok" })));
    }
}
