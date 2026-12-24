//! Antigravity, through its terminal agent (`agy`) kept open with lines of JSON. Written from Google's documentation,
//! without having it: see docs/rick.md for what is still to be proven.

use super::acp::written;
use super::line_program::LineProgram;
use super::{json_in, own_folder, trouble, Fail, Maker, Mind, Rules, Stop, AUTOMATIC};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

pub const MAKER: Maker = Maker { id: "antigravity", is_local: false, is_proven: false, open, needs_key: false, program: find_agy, models };
const LISTS_IN: Duration = Duration::from_secs(20);
/// Every kind of action it has. For Antigravity a denial always wins, whatever the user allowed before.
const DENIED: &[&str] = &["read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "download_url(*)", "command(*)", "unsandboxed(*)", "mcp(*)"];

fn find_agy() -> Option<PathBuf> {
    find_program(&["agy.exe", "agy.cmd"])
}
fn command() -> Option<Command> {
    let mut command = Command::new(find_agy()?);
    command.env(crate::agent_pipe::OWN_RUN, "1").current_dir(own_folder("empty"));
    Some(command)
}

/// One in each line: its name, spaces, and what it is called.
fn models_in(list: &str) -> Vec<String> {
    list.lines().filter_map(|line| line.split_once("  ")).map(|(name, _)| name.trim()).filter(|name| name.contains('-') && !name.contains(' ')).map(String::from).collect()
}
fn models() -> Vec<String> {
    let list = command().and_then(|mut command| { command.arg("models"); run_quietly(command, LISTS_IN) });
    list.map(|said| models_in(&said.out)).filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

struct Antigravity { program: LineProgram, rules: String }

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    // Its guide asks for files on Windows, where a program may lose the quotes of what it is given.
    let folder = own_folder("antigravity");
    let file = |name: &str, content: Value| { let path = folder.join(name); std::fs::write(&path, content.to_string()).map(|()| path).map_err(|_| Fail::Offline) };
    let (settings, schema) = (file("settings.json", json!({ "permissions": { "deny": DENIED } }))?, file("answer.json", rules.schema.clone())?);
    let mut command = command().ok_or(Fail::Missing)?;
    command.args(["--input-format", "stream-json", "--output-format", "stream-json", "--sandbox", "--disable-slash-commands"]).arg("--settings").arg(settings).arg("--json-schema").arg(schema);
    if !model.is_empty() && model != AUTOMATIC { command.args(["--model", model]); }
    Ok(Box::new(Antigravity { program: LineProgram::start(command)?, rules: written(rules) }))
}

/// It explains its errors in English.
fn why(text: &str) -> Fail {
    let text = text.to_lowercase();
    let says = |words: &[&str]| words.iter().any(|word| text.contains(word));
    if says(&["authentication", "not logged", "sign in", "log in", "login"]) { Fail::SignedOut }
    else if says(&["quota", "limit", "exhausted"]) { Fail::Limit }
    else if says(&["model"]) { Fail::Missing }
    else { Fail::Offline }
}

/// None while the turn goes on.
fn read_event(line: &Value) -> Option<Result<Value, Fail>> {
    match line["event"].as_str()? {
        "step_update" if line["step_update"]["step_type"] == "tool" => { trouble::note(&format!("it used the tool {}", line["step_update"]["tool_name"])); Some(Err(Fail::Meddled)) }
        "result" => {
            let result = &line["result"];
            if result["status"] != "SUCCESS" { return Some(Err(why(result["error"].as_str().unwrap_or_default()))) }
            let answer = &result["structured_output"];
            Some(Ok(if answer.is_object() { answer.clone() } else { json_in(result["response"].as_str().unwrap_or_default()) }))
        }
        _ => None,
    }
}

impl Mind for Antigravity {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        let content = std::mem::take(&mut self.rules) + text;
        let told = self.program.write(&json!({ "event": "user", "message": { "content": content } }));
        let heard = told.and_then(|()| self.program.wait_for(stop, |line| read_event(&line)));
        // It ends without an answer when it is signed out or does not know something it was given.
        heard.map_err(|fail| if fail == Fail::Offline { why(&self.program.complaints()) } else { fail })?
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_turn_ends_with_its_result() {
        assert_eq!(read_event(&json!({ "event": "init", "init": {} })), None);
        assert_eq!(read_event(&json!({ "event": "step_update", "step_update": { "step_type": "agent_response", "text_delta": "{" } })), None);
        let result = |result: Value| read_event(&json!({ "event": "result", "result": result }));
        assert_eq!(result(json!({ "status": "SUCCESS", "response": "", "structured_output": { "a": 1 } })), Some(Ok(json!({ "a": 1 }))));
        assert_eq!(result(json!({ "status": "SUCCESS", "response": "{\"a\":2}\n" })), Some(Ok(json!({ "a": 2 }))));
        assert_eq!(result(json!({ "status": "ERROR", "error": "authentication required" })), Some(Err(Fail::SignedOut)));
    }

    #[test]
    fn using_a_tool_ends_it() {
        assert_eq!(read_event(&json!({ "event": "step_update", "step_update": { "step_type": "tool", "tool_name": "run_command" } })), Some(Err(Fail::Meddled)));
    }

    #[test]
    fn the_models_are_the_first_word_of_each_line() {
        assert_eq!(models_in("gemini-4-hydrogen-medium        Gemini Hydrogen (Medium)\nAvailable models:\n"), ["gemini-4-hydrogen-medium"]);
    }
}
