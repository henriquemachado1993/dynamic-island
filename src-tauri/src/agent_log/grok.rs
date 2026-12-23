//! Grok Build: ~/.grok/sessions/<folder>/<session>/updates.jsonl, with the title and the folder in summary.json beside it.
//! Written from its public source (github.com/xai-org/grok-build), where each row is an update of the Agent Client Protocol.

use super::{joined_text, main_argument, shorten, text_at, Entry, FileChange, LONGEST_OUTPUT, LONGEST_TEXT};
use serde_json::{json, Value};
use std::path::Path;

/// Shown as the plan, so not as a step too.
const PLAN_TOOL: &str = "todo_write";

fn summary_of(log: &Path) -> Value {
    let text = std::fs::read(log.with_file_name("summary.json")).unwrap_or_default();
    serde_json::from_slice(&text).unwrap_or_default()
}

/// Agents started by another one have a conversation of their own, which the user did not open.
pub fn is_helper(log: &Path) -> bool {
    let summary = summary_of(log);
    // Rick's conversations are in a folder of the island.
    if text_at(&summary["info"], "cwd").contains(crate::rick::OWN_FOLDER) { return true }
    summary["hidden"].as_bool().unwrap_or_else(|| text_at(&summary, "session_kind").starts_with("subagent"))
}

/// What the conversation is called and where it works, which its rows do not say.
pub fn about(log: &Path) -> Vec<Entry> {
    let summary = summary_of(log);
    let title = ["generated_title", "session_summary"].iter().filter_map(|key| summary[*key].as_str()).find(|title| !title.trim().is_empty());
    let folder = summary["info"]["cwd"].as_str().map(|path| Entry::Folder { path: path.into() });
    folder.into_iter().chain(title.map(|text| Entry::Title { text: text.into() })).collect()
}

/// What was typed: a message sent in the middle of the work comes wrapped for the model, with the original beside it.
fn typed_text(content: &Value) -> &str {
    let text = content["_meta"]["displayText"].as_str().or(content["text"].as_str()).unwrap_or_default();
    text.trim()
}

fn read_user(update: &Value) -> Vec<Entry> {
    let marked = |mark: &str| update["_meta"][mark] == true;
    if marked("hostTurn") {
        return vec![];
    }
    let text = typed_text(&update["content"]);
    let shown = (!text.is_empty() && !marked("hideFromScrollback")).then(|| Entry::User { text: shorten(text, LONGEST_TEXT) });
    shown.into_iter().chain([Entry::Working { on: true }]).collect()
}

/// Only the lines that differ: some edits come with the whole file, before and after.
fn read_diff(diff: &Value) -> FileChange {
    let lines = |key: &str| diff[key].as_str().unwrap_or_default().lines().collect::<Vec<_>>();
    let (old, new) = (lines("oldText"), lines("newText"));
    let start = old.iter().zip(&new).take_while(|(a, b)| a == b).count();
    let end = old[start..].iter().rev().zip(new[start..].iter().rev()).take_while(|(a, b)| a == b).count();
    let changed = |lines: &[&str]| lines[start..lines.len() - end].join("\n");
    FileChange::replaced(&text_at(diff, "path"), &changed(&old), &changed(&new))
}

fn read_call(call: &Value) -> Vec<Entry> {
    // The first title is the tool's own name; the later ones are written for people.
    let (tool, input) = (text_at(call, "title"), &call["rawInput"]);
    let step = Entry::Step { call: text_at(call, "toolCallId"), title: text_at(input, "description"), detail: main_argument(input), tool };
    let is_plan = matches!(&step, Entry::Step { tool, .. } if tool == PLAN_TOOL);
    (!is_plan).then_some(step).into_iter().chain([Entry::Working { on: true }]).collect()
}

/// A call is told many times while it runs; only its end matters here.
fn read_result(call: &Value) -> Vec<Entry> {
    let completed = match call["status"].as_str() {
        Some("completed") => true,
        Some("failed") => false,
        _ => return vec![],
    };
    let parts = call["content"].as_array().map(Vec::as_slice).unwrap_or_default();
    let files = parts.iter().filter(|part| part["type"] == "diff").map(read_diff).collect();
    let output = parts.iter().map(|part| joined_text(&json!([part["content"]]))).filter(|text| !text.is_empty()).collect::<Vec<_>>().join("\n");
    // A command that ran to its end is "completed" even when it went wrong.
    let ok = completed && call["rawOutput"]["exit_code"].as_i64().unwrap_or(0) == 0;
    vec![Entry::Done { call: text_at(call, "toolCallId"), ok, output: shorten(output.trim(), LONGEST_OUTPUT), files }]
}

fn read_plan(plan: &Value) -> Vec<Entry> {
    plan["entries"].as_array().map(|items| Entry::Plan { change: json!({ "items": items }) }).into_iter().collect()
}

pub fn read(row: &Value) -> Vec<Entry> {
    let update = &row["params"]["update"];
    match update["sessionUpdate"].as_str().unwrap_or_default() {
        "user_message_chunk" => read_user(update),
        "agent_message_chunk" => vec![Entry::SayMore { text: shorten(update["content"]["text"].as_str().unwrap_or_default(), LONGEST_TEXT) }],
        "tool_call" => read_call(update),
        "tool_call_update" => read_result(update),
        "plan" => read_plan(update),
        "turn_completed" => vec![Entry::Working { on: false }],
        _ => vec![],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn update(update: Value) -> Vec<Entry> {
        read(&json!({ "timestamp": 1, "method": "session/update", "params": { "sessionId": "s", "update": update } }))
    }

    #[test]
    fn a_turn_goes_from_the_question_to_its_end() {
        let text = |kind: &str, text: &str| update(json!({ "sessionUpdate": kind, "content": { "type": "text", "text": text } }));
        assert_eq!(text("user_message_chunk", "fix it"), [Entry::User { text: "fix it".into() }, Entry::Working { on: true }]);
        assert_eq!(text("agent_message_chunk", "Done, "), [Entry::SayMore { text: "Done, ".into() }]);
        assert!(text("agent_thought_chunk", "hmm").is_empty());
        assert_eq!(update(json!({ "sessionUpdate": "turn_completed", "prompt_id": "p", "stop_reason": "end_turn" })), [Entry::Working { on: false }]);
    }

    #[test]
    fn what_the_user_did_not_type_is_not_shown_as_theirs() {
        let content = json!({ "type": "text", "text": "<user_query>wait</user_query>", "_meta": { "displayText": "wait" } });
        let typed = update(json!({ "sessionUpdate": "user_message_chunk", "content": content, "_meta": { "interjection": true } }));
        assert_eq!(typed[0], Entry::User { text: "wait".into() });
        let hidden = update(json!({ "sessionUpdate": "user_message_chunk", "content": { "type": "text", "text": "a task ended" }, "_meta": { "hideFromScrollback": true } }));
        assert_eq!(hidden, [Entry::Working { on: true }]);
    }

    #[test]
    fn a_step_starts_with_the_call_and_ends_once() {
        let start = update(json!({ "sessionUpdate": "tool_call", "toolCallId": "1", "title": "run_terminal_command", "status": "pending", "rawInput": { "command": "npm test", "description": "Run tests" } }));
        assert_eq!(start[0], Entry::Step { call: "1".into(), tool: "run_terminal_command".into(), title: "Run tests".into(), detail: "npm test".into() });
        assert!(update(json!({ "sessionUpdate": "tool_call_update", "toolCallId": "1", "status": "in_progress" })).is_empty());
        let end = |code: i32| update(json!({ "sessionUpdate": "tool_call_update", "toolCallId": "1", "status": "completed", "rawOutput": { "type": "Bash", "exit_code": code },
            "content": [{ "type": "content", "content": { "type": "text", "text": "2 failed\n" } }] }));
        assert_eq!(end(0), [Entry::Done { call: "1".into(), ok: true, output: "2 failed".into(), files: vec![] }]);
        assert!(matches!(end(1)[0], Entry::Done { ok: false, .. }));
    }

    #[test]
    fn an_edit_shows_only_the_lines_that_differ() {
        let diff = read_diff(&json!({ "type": "diff", "path": "a.js", "oldText": "one\ntwo\nthree", "newText": "one\n2\nand\nthree" }));
        assert_eq!((diff.added, diff.removed, diff.lines), (2, 1, vec!["-two".to_string(), "+2".into(), "+and".into()]));
        let repeated = read_diff(&json!({ "path": "a.js", "oldText": "x\nx", "newText": "x" }));
        assert_eq!((repeated.added, repeated.removed), (0, 1));
        assert_eq!(read_diff(&json!({ "path": "new.js", "newText": "a" })).added, 1);
    }

    #[test]
    fn the_plan_is_not_a_step_too() {
        assert_eq!(update(json!({ "sessionUpdate": "tool_call", "toolCallId": "1", "title": "todo_write", "rawInput": {} })), [Entry::Working { on: true }]);
        let items = json!([{ "content": "Read", "priority": "medium", "status": "in_progress" }]);
        assert_eq!(update(json!({ "sessionUpdate": "plan", "entries": items })), [Entry::Plan { change: json!({ "items": items }) }]);
    }

    #[test]
    fn the_summary_tells_the_title_the_folder_and_the_helpers() {
        let folder = std::env::temp_dir().join(format!("island-grok-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let log = folder.join("updates.jsonl");
        assert!(about(&log).is_empty() && !is_helper(&log));
        let write = |summary: Value| std::fs::write(folder.join("summary.json"), summary.to_string()).unwrap();
        write(json!({ "info": { "id": "s", "cwd": "D:\\shop" }, "session_summary": "fix it", "generated_title": "Fix the cart" }));
        assert_eq!(about(&log), [Entry::Folder { path: "D:\\shop".into() }, Entry::Title { text: "Fix the cart".into() }]);
        write(json!({ "session_kind": "subagent_fork" }));
        assert!(is_helper(&log));
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
