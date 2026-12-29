//! Claude Code: ~/.claude/projects/<folder>/<session>.jsonl

use super::{joined_text, main_argument, say, shorten, text_at, Entry, FileChange, LONGEST_OUTPUT, LONGEST_TEXT};
use serde_json::{json, Value};

/// Written into the user's messages by the program, not by the user.
const INSERTED: [&str; 7] =
    ["system-reminder", "local-command-caveat", "local-command-stdout", "command-name", "command-message", "command-args", "task-notification"];
/// Bookkeeping that says nothing about the work.
const SILENT_TOOLS: [&str; 2] = ["ToolSearch", "mark_chapter"];

fn without_inserted(text: &str) -> String {
    let mut text = text.to_string();
    for tag in INSERTED {
        while let Some(start) = text.find(&format!("<{tag}")) {
            let close = format!("</{tag}>");
            let end = text[start..].find(&close).map_or(text.len(), |at| start + at + close.len());
            text.replace_range(start..end, "");
        }
    }
    text.trim().to_string()
}

fn read_user(row: &Value) -> Vec<Entry> {
    let content = &row["message"]["content"];
    let mut entries: Vec<Entry> = content.as_array().into_iter().flatten().filter(|part| part["type"] == "tool_result").map(|part| read_result(part, &row["toolUseResult"])).collect();
    let text = without_inserted(&joined_text(content));
    if text.starts_with("[Request interrupted") {
        entries.push(Entry::Working { on: false });
    } else if entries.is_empty() && !text.is_empty() && !text.starts_with("[SYSTEM NOTIFICATION") {
        entries.extend([Entry::User { text: shorten(&text, LONGEST_TEXT) }, Entry::Working { on: true }]);
    }
    entries
}

fn hunk_lines(hunks: &Value) -> Vec<String> {
    let lines = hunks.as_array().into_iter().flatten().flat_map(|hunk| hunk["lines"].as_array().into_iter().flatten());
    lines.filter_map(|line| line.as_str()).map(str::to_string).collect()
}

fn read_files(result: &Value) -> Vec<FileChange> {
    let by_command = result["bashEditDiff"]["files"].as_array().into_iter().flatten();
    let mut files: Vec<_> = by_command.map(|file| FileChange::new(&text_at(file, "filePath"), hunk_lines(&file["hunks"]))).collect();
    if let (Some(path), Some(hunks)) = (result["filePath"].as_str(), result["structuredPatch"].as_array()) {
        let written = result["content"].as_str().filter(|_| hunks.is_empty() && result["type"] == "create");
        files.push(match written {
            Some(text) => FileChange::replaced(path, "", text),
            None => FileChange::new(path, hunk_lines(&result["structuredPatch"])),
        });
    }
    files
}

fn read_result(part: &Value, result: &Value) -> Entry {
    let printed = [text_at(result, "stdout"), text_at(result, "stderr")].join("\n");
    let output = if printed.trim().is_empty() { joined_text(&part["content"]) } else { printed };
    Entry::Done { call: text_at(part, "tool_use_id"), ok: part["is_error"] != true, output: shorten(output.trim(), LONGEST_OUTPUT), files: read_files(result) }
}

fn read_call(part: &Value) -> Option<Entry> {
    let (name, input) = (text_at(part, "name"), &part["input"]);
    let tool = name.rsplit("__").next().unwrap_or_default().to_string();
    match tool.as_str() {
        "update_plan" => return Some(Entry::Plan { change: input.clone() }),
        "TodoWrite" => return Some(Entry::Plan { change: json!({ "items": input["todos"] }) }),
        silent if SILENT_TOOLS.contains(&silent) => return None,
        _ => {}
    }
    Some(Entry::Step { call: text_at(part, "id"), tool, title: text_at(input, "description"), detail: main_argument(input) })
}

fn read_assistant(message: &Value) -> Vec<Entry> {
    let parts = message["content"].as_array().into_iter().flatten();
    let mut entries: Vec<Entry> = parts
        .filter_map(|part| match part["type"].as_str()? {
            "text" => say(part["text"].as_str()?),
            "tool_use" => read_call(part),
            _ => None,
        })
        .collect();
    // An error of the service comes as a "stop_sequence", and nothing follows it.
    let is_over = matches!(message["stop_reason"].as_str(), Some("end_turn" | "stop_sequence" | "refusal"));
    entries.push(Entry::Working { on: !is_over });
    entries
}

pub fn read(row: &Value) -> Vec<Entry> {
    // The summary left by /compact is written as if the user had said it, and no answer follows it.
    if row["isSidechain"] == true || row["isMeta"] == true || row["isCompactSummary"] == true {
        return vec![];
    }
    let mut entries: Vec<Entry> = row["cwd"].as_str().map(|path| Entry::Folder { path: path.to_string() }).into_iter().collect();
    entries.extend(match row["type"].as_str() {
        Some("user") => read_user(row),
        Some("assistant") => read_assistant(&row["message"]),
        Some("custom-title") => vec![Entry::Title { text: text_at(row, "customTitle") }],
        _ => vec![],
    });
    entries
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_the_program_inserts_is_not_shown_as_the_users_words() {
        let row = |text: &str| json!({ "type": "user", "message": { "content": text } });
        assert_eq!(read(&row("<system-reminder>secret</system-reminder>\nfix it"))[0], Entry::User { text: "fix it".into() });
        assert!(read(&row("<command-name>/model</command-name><command-args>x</command-args>")).is_empty());
        assert_eq!(read(&row("[Request interrupted by user]")), [Entry::Working { on: false }]);
    }

    #[test]
    fn a_conversation_that_was_compacted_is_not_working() {
        let summary = json!({ "type": "user", "cwd": "D:/shop", "isCompactSummary": true, "message": { "content": "This session is being continued from a previous conversation" } });
        let command = json!({ "type": "user", "message": { "content": "<command-name>/compact</command-name><command-message>compact</command-message>" } });
        let output = json!({ "type": "user", "message": { "content": "<local-command-stdout>Compacted</local-command-stdout>" } });
        for row in [summary, command, output] { assert_eq!(read(&row), [], "{row}") }
    }

    #[test]
    fn edits_carry_their_diff_whether_by_tool_or_by_command() {
        let hunks = json!([{ "lines": [" a", "-b", "+c", "+d"] }]);
        let files = |result: Value| match &read(&json!({ "type": "user", "toolUseResult": result, "message": { "content": [{ "type": "tool_result", "tool_use_id": "1", "content": "ok" }] } }))[0] {
            Entry::Done { files, .. } => files.iter().map(|f| (f.path.clone(), f.added, f.removed)).collect::<Vec<_>>(),
            other => panic!("{other:?}"),
        };
        assert_eq!(files(json!({ "filePath": "x.js", "structuredPatch": hunks })), [("x.js".to_string(), 2, 1)]);
        assert_eq!(files(json!({ "bashEditDiff": { "files": [{ "filePath": "y.js", "hunks": hunks }] } })), [("y.js".to_string(), 2, 1)]);
        assert_eq!(files(json!({ "type": "create", "filePath": "z.js", "content": "1\n2", "structuredPatch": [] })), [("z.js".to_string(), 2, 0)]);
    }

    #[test]
    fn an_answer_ends_the_work_and_a_call_does_not() {
        let row = |part: Value, stop: &str| read(&json!({ "type": "assistant", "message": { "content": [part], "stop_reason": stop } }));
        assert_eq!(row(json!({ "type": "text", "text": "**done**" }), "end_turn"), [Entry::Say { text: "**done**".into() }, Entry::Working { on: false }]);
        let call = row(json!({ "type": "tool_use", "id": "1", "name": "Bash", "input": { "command": "ls", "description": "List files" } }), "tool_use");
        assert_eq!(call[0], Entry::Step { call: "1".into(), tool: "Bash".into(), title: "List files".into(), detail: "ls".into() });
        assert_eq!(call[1], Entry::Working { on: true });
        assert_eq!(row(json!({ "type": "text", "text": "API Error" }), "stop_sequence")[1], Entry::Working { on: false });
    }
}
