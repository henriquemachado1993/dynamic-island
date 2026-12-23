//! What Claude Code is doing, told by its hooks, and the user's answers to its permission requests and those of Codex.
//! Events are only shown, never stored.

use crate::agent_pipe::{listen, Caller, CALLED_BY};
use crate::permission_rules::rules_in;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// After this the question goes back to the terminal.
const ANSWER_LIMIT: Duration = Duration::from_secs(120);
/// Codex shows nothing in its terminal while the island is asked, so it gets the question back sooner.
const CODEX_ANSWER_LIMIT: Duration = Duration::from_secs(60);
/// A longer request is not shown whole, so it cannot be approved from here.
const LONGEST_REQUEST: usize = 4000;
/// These need a real choice from the user, which only Claude Code can offer.
const TERMINAL_ONLY: [&str; 2] = ["AskUserQuestion", "ExitPlanMode"];

static WAITING: Mutex<Option<HashMap<u64, Sender<Verdict>>>> = Mutex::new(None);
static LAST_ASK: AtomicU64 = AtomicU64::new(0);

#[derive(serde::Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "snake_case")]
pub enum Verdict { Allow, Always, Deny, Terminal }

#[derive(serde::Serialize, Clone, Debug)]
struct AgentEvent {
    agent: String,
    session: String,
    event: String,
    project: String,
    tool: String,
    call: String,
    detail: String,
    /// What a command asks for besides itself, such as running without the sandbox: name and value.
    extras: Vec<(String, String)>,
    /// Set while an answer from the island is awaited.
    ask: Option<u64>,
    /// What "always" would allow from then on. Empty when that cannot be chosen.
    always: Vec<String>,
    too_long: bool,
}

fn text(event: &Value, key: &str) -> String {
    event[key].as_str().unwrap_or_default().to_string()
}

/// The part of a tool call that says what it will do.
fn describe(tool_input: &Value) -> String {
    let main = ["command", "file_path", "pattern", "url", "query", "description"].iter().find_map(|key| tool_input[*key].as_str());
    main.map(str::to_string).unwrap_or_else(|| if tool_input.is_null() { String::new() } else { tool_input.to_string() })
}

fn is_shell(tool: &str) -> bool {
    matches!(tool, "Bash" | "PowerShell")
}

/// Before approving, everything counts: a plain command as it is, anything else in full.
fn describe_fully(tool: &str, tool_input: &Value) -> String {
    let command = tool_input["command"].as_str().filter(|_| is_shell(tool));
    command.map(str::to_string).unwrap_or_else(|| serde_json::to_string_pretty(tool_input).unwrap_or_default())
}

/// These only say what the command is for and how long it may take.
const HARMLESS_OPTIONS: [&str; 3] = ["command", "description", "timeout"];

/// Shown apart from the command, which could otherwise be approved for more than it says.
fn extras_of(tool: &str, tool_input: &Value) -> Vec<(String, String)> {
    let options = tool_input.as_object().filter(|_| is_shell(tool) && tool_input["command"].is_string()).into_iter().flatten();
    let counts = |(name, value): &(&String, &Value)| !HARMLESS_OPTIONS.contains(&name.as_str()) && !value.is_null() && **value != false;
    options.filter(counts).map(|(name, value)| (name.clone(), value.as_str().map_or_else(|| value.to_string(), str::to_string))).collect()
}

fn shorten(full: String, limit: usize) -> (String, bool) {
    match full.char_indices().nth(limit) {
        Some((end, _)) => (full[..end].to_string(), true),
        None => (full, false),
    }
}

fn summarize(event: &Value) -> AgentEvent {
    let (name, tool) = (text(event, "hook_event_name"), text(event, "tool_name"));
    let asking = name == "PermissionRequest";
    let full = match name.as_str() {
        "UserPromptSubmit" => text(event, "prompt"),
        "PermissionRequest" => describe_fully(&tool, &event["tool_input"]),
        _ => describe(&event["tool_input"]),
    };
    let extras = if asking { extras_of(&tool, &event["tool_input"]) } else { vec![] };
    let extras_length: usize = extras.iter().map(|(name, value)| name.len() + value.len()).sum();
    let (detail, too_long) = shorten(full, if asking { LONGEST_REQUEST } else { 300 });
    AgentEvent {
        agent: if event[CALLED_BY] == "codex" { "codex" } else { "claude" }.into(),
        session: text(event, "session_id"),
        project: text(event, "cwd").rsplit(['\\', '/']).next().unwrap_or_default().to_string(),
        call: text(event, "tool_use_id"),
        event: name,
        tool,
        detail,
        extras,
        ask: None,
        always: rules_in(&event["permission_suggestions"]),
        too_long: too_long || extras_length > LONGEST_REQUEST,
    }
}

/// What Claude Code expects back. Nothing at all means "ask in the terminal".
fn reply(verdict: Verdict, event: &Value) -> String {
    let decision = match verdict {
        Verdict::Terminal => return String::new(),
        Verdict::Allow => json!({ "behavior": "allow" }),
        Verdict::Always => json!({ "behavior": "allow", "updatedPermissions": event["permission_suggestions"] }),
        Verdict::Deny => json!({ "behavior": "deny", "message": "The user denied this from Dynamic Island." }),
    };
    json!({ "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": decision } }).to_string()
}

fn wait_for_answer(app: &AppHandle, mut shown: AgentEvent, caller: &Caller) -> Verdict {
    let id = LAST_ASK.fetch_add(1, Ordering::Relaxed) + 1;
    let (answer, answered) = channel();
    WAITING.lock().unwrap().get_or_insert_default().insert(id, answer);
    shown.ask = Some(id);
    let limit = if shown.agent == "codex" { CODEX_ANSWER_LIMIT } else { ANSWER_LIMIT };
    let _ = app.emit("agent", shown);
    let start = Instant::now();
    let verdict = loop {
        match answered.recv_timeout(Duration::from_millis(400)) {
            Ok(verdict) => break verdict,
            // The agent may have been answered elsewhere, or closed.
            Err(RecvTimeoutError::Timeout) if caller.is_waiting() && start.elapsed() < limit => {}
            Err(_) => break Verdict::Terminal,
        }
    };
    WAITING.lock().unwrap().get_or_insert_default().remove(&id);
    let _ = app.emit("agent_answered", id);
    verdict
}

fn take_call(app: &AppHandle, caller: Caller) {
    let Some(event) = caller.read_event() else { return };
    let shown = summarize(&event);
    let hidden = crate::audio::HIDDEN.load(Ordering::Relaxed);
    if shown.event != "PermissionRequest" || hidden || TERMINAL_ONLY.contains(&shown.tool.as_str()) {
        let _ = app.emit("agent", shown);
        return caller.answer("");
    }
    let verdict = wait_for_answer(app, shown, &caller);
    caller.answer(&reply(verdict, &event));
}

#[tauri::command]
pub fn agent_answer(id: u64, verdict: Verdict) {
    if let Some(waiting) = WAITING.lock().unwrap().get_or_insert_default().get(&id) {
        let _ = waiting.send(verdict);
    }
}

pub fn start(app: AppHandle) {
    listen(move |caller| take_call(&app, caller));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(input: Value) -> Value {
        json!({ "hook_event_name": "PermissionRequest", "session_id": "s", "cwd": "D:\\work\\shop", "tool_name": "Bash", "tool_input": input,
            "permission_suggestions": [{ "type": "addRules", "behavior": "allow", "rules": [{ "toolName": "Bash", "ruleContent": "npm run *" }] }] })
    }

    #[test]
    fn a_request_is_shown_whole_or_marked_as_too_long() {
        let shown = summarize(&request(json!({ "command": "npm run build", "description": "harmless" })));
        assert_eq!((shown.project.as_str(), shown.detail.as_str(), shown.too_long), ("shop", "npm run build", false));
        assert_eq!(shown.always, ["Bash(npm run *)"]);
        assert!(summarize(&request(json!({ "command": "é".repeat(LONGEST_REQUEST + 1) }))).too_long);
        assert_eq!(shown.agent, "claude");
        assert!(describe_fully("Write", &json!({ "file_path": "a", "content": "secret part" })).contains("secret part"));
    }

    #[test]
    fn what_a_command_asks_for_besides_itself_is_told() {
        let extras = |input: Value| summarize(&request(input)).extras;
        assert!(extras(json!({ "command": "ls", "description": "List", "timeout": 5000, "run_in_background": false })).is_empty());
        assert_eq!(extras(json!({ "command": "ls", "dangerouslyDisableSandbox": true })), [("dangerouslyDisableSandbox".to_string(), "true".to_string())]);
        assert!(summarize(&request(json!({ "command": "ls", "other": "x".repeat(LONGEST_REQUEST + 1) }))).too_long);
    }

    /// As `codex-rs/hooks/src/schema.rs` writes it: without suggestions, so there is nothing to always allow.
    #[test]
    fn a_request_of_codex_is_read_like_the_others() {
        let shown = summarize(&json!({ "island_agent": "codex", "hook_event_name": "PermissionRequest", "session_id": "s", "turn_id": "t", "transcript_path": null, "cwd": "D:\\work\\shop",
            "model": "m", "permission_mode": "default", "tool_name": "apply_patch", "tool_input": { "command": "*** Begin Patch" } }));
        assert_eq!((shown.agent.as_str(), shown.project.as_str(), shown.always.len()), ("codex", "shop", 0));
        assert!(shown.detail.contains("*** Begin Patch"));
    }

    #[test]
    fn answers_follow_the_hook_format() {
        let event = request(json!({}));
        let decision = |v| serde_json::from_str::<Value>(&reply(v, &event)).unwrap()["hookSpecificOutput"]["decision"].clone();
        assert_eq!(decision(Verdict::Allow), json!({ "behavior": "allow" }));
        assert_eq!(decision(Verdict::Always)["updatedPermissions"], event["permission_suggestions"]);
        assert_eq!(decision(Verdict::Deny)["behavior"], "deny");
        assert_eq!(reply(Verdict::Terminal, &event), "");
    }
}
