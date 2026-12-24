//! Codex: ~/.codex/sessions/<year>/<month>/<day>/rollout-<...>.jsonl

use super::{joined_text, say, shorten, text_at, Entry, FileChange, LONGEST_OUTPUT, LONGEST_TEXT};
use serde_json::{json, Value};

/// "powershell -Command <what it runs>": only the end matters to the reader.
fn read_command(item: &Value) -> String {
    let parsed = item["parsed_cmd"].as_array().and_then(|parts| parts.first()).and_then(|part| part["cmd"].as_str());
    let last = item["command"].as_array().and_then(|words| words.last()).and_then(|word| word.as_str());
    shorten(parsed.or(last).unwrap_or_default(), LONGEST_OUTPUT)
}

fn finished(item: &Value, tool: &str, detail: String, ok: bool, output: &str, files: Vec<FileChange>) -> Vec<Entry> {
    let call = text_at(item, "id");
    let output = shorten(output.trim(), LONGEST_OUTPUT);
    vec![Entry::Step { call: call.clone(), tool: tool.into(), title: String::new(), detail }, Entry::Done { call, ok, output, files }]
}

/// The names of the file come before the first "@@". After it, "--- x" is a removed line that starts with "-- x".
fn diff_lines(diff: &str) -> Vec<String> {
    diff.lines().skip_while(|line| !line.starts_with("@@")).filter(|line| !["@@", "\\"].iter().any(|mark| line.starts_with(mark))).map(str::to_string).collect()
}

fn read_files(changes: &Value) -> Vec<FileChange> {
    let changes = changes.as_object().into_iter().flatten();
    changes
        .map(|(path, change)| match change["unified_diff"].as_str() {
            Some(diff) => FileChange::new(path, diff_lines(diff)),
            None if change["type"] == "delete" => FileChange::replaced(path, change["content"].as_str().unwrap_or_default(), ""),
            None => FileChange::replaced(path, "", change["content"].as_str().unwrap_or_default()),
        })
        .collect()
}

fn read_item(item: &Value) -> Vec<Entry> {
    match item["type"].as_str().unwrap_or_default() {
        "UserMessage" => vec![Entry::User { text: shorten(joined_text(&item["content"]).trim(), LONGEST_TEXT) }],
        "AgentMessage" => say(&joined_text(&item["content"])).into_iter().collect(),
        "Plan" => say(&text_at(item, "text")).into_iter().collect(),
        "CommandExecution" => finished(item, "Bash", read_command(item), item["exit_code"].as_i64().unwrap_or(0) == 0, &text_at(item, "aggregated_output"), vec![]),
        "FileChange" => {
            let files = read_files(&item["changes"]);
            let names = files.iter().map(|file| file.path.as_str()).collect::<Vec<_>>().join(", ");
            finished(item, "Edit", names, true, "", files)
        }
        "McpToolCall" => finished(item, &text_at(item, "tool"), shorten(&item["arguments"].to_string(), 300), item["status"] != "failed", &joined_text(&item["result"]["content"]), vec![]),
        "WebSearch" => finished(item, "WebSearch", text_at(item, "query"), true, "", vec![]),
        _ => vec![],
    }
}

fn read_plan(call: &Value) -> Option<Entry> {
    let plan: Value = serde_json::from_str(call["arguments"].as_str()?).ok()?;
    let items = plan["plan"].as_array()?.iter().map(|step| json!({ "content": step["step"], "status": step["status"] })).collect::<Vec<_>>();
    Some(Entry::Plan { change: json!({ "items": items }) })
}

/// "rollout-<when>-<id>" is called by its id, as its hooks do.
pub fn name_of(file: &str) -> &str {
    const ID: usize = 36;
    file.len().checked_sub(ID).filter(|start| file.is_char_boundary(*start) && file[..*start].ends_with('-')).map_or(file, |start| &file[start..])
}

/// Agents started by another one have their own files; the main conversation already tells about them.
pub fn is_helper(first_row: &Value) -> bool {
    first_row["payload"]["thread_source"].as_str().is_some_and(|source| source.contains("sub"))
}

pub fn read(row: &Value) -> Vec<Entry> {
    let payload = &row["payload"];
    match (row["type"].as_str().unwrap_or_default(), payload["type"].as_str().unwrap_or_default()) {
        ("session_meta" | "turn_context", _) => payload["cwd"].as_str().map(|path| Entry::Folder { path: path.into() }).into_iter().collect(),
        ("event_msg", "item_completed") => read_item(&payload["item"]),
        ("event_msg", "task_started") => vec![Entry::Working { on: true }],
        ("event_msg", "task_complete" | "turn_aborted") => vec![Entry::Working { on: false }],
        ("response_item", "function_call") if payload["name"] == "update_plan" => read_plan(payload).into_iter().collect(),
        _ => vec![],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(item: Value) -> Vec<Entry> {
        read(&json!({ "type": "event_msg", "payload": { "type": "item_completed", "item": item } }))
    }

    #[test]
    fn a_conversation_is_called_as_its_hooks_call_it() {
        assert_eq!(name_of("rollout-2026-12-11T20-59-33-01a2678c-3d86-70d2-b1d8-970396310365"), "01a2678c-3d86-70d2-b1d8-970396310365");
        assert_eq!(name_of("short"), "short");
    }

    #[test]
    fn commands_and_file_changes_are_steps() {
        let command = item(json!({ "type": "CommandExecution", "id": "1", "command": ["pwsh", "-Command", "npm test"], "exit_code": 1, "aggregated_output": "1 failed\n" }));
        assert_eq!(command[0], Entry::Step { call: "1".into(), tool: "Bash".into(), title: "".into(), detail: "npm test".into() });
        assert_eq!(command[1], Entry::Done { call: "1".into(), ok: false, output: "1 failed".into(), files: vec![] });
        let change = item(json!({ "type": "FileChange", "id": "2", "changes": { "a.js": { "type": "update", "unified_diff": "--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n z" } } }));
        let Entry::Done { files, .. } = &change[1] else { panic!() };
        assert_eq!((files[0].added, files[0].removed, files[0].lines.len()), (1, 1, 3));
    }

    #[test]
    fn a_changed_line_that_looks_like_a_header_still_counts() {
        assert_eq!(diff_lines("--- a.sql\n+++ b.sql\n@@ -1,2 +1 @@\n--- old comment\n+++i;\n\\ No newline at end of file"), ["--- old comment", "+++i;"]);
    }

    #[test]
    fn helpers_are_told_apart() {
        assert!(is_helper(&json!({ "payload": { "thread_source": "subagent" } })));
        assert!(!is_helper(&json!({ "payload": { "thread_source": "user" } })));
    }
}
