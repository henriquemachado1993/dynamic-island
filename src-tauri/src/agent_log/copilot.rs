//! Copilot CLI: ~/.copilot/session-state/<session>/events.jsonl

use super::{joined_text, main_argument, say, shorten, text_at, Entry, FileChange, LONGEST_OUTPUT, LONGEST_TEXT};
use serde_json::Value;

/// It does not record diffs, only what the edit was asked to do.
fn read_files(tool: &str, arguments: &Value) -> Vec<FileChange> {
    let text = |key| arguments[key].as_str().unwrap_or_default();
    match tool {
        "edit" | "str_replace" => vec![FileChange::replaced(text("path"), text("old_str"), text("new_str"))],
        "create" | "write" => vec![FileChange::replaced(text("path"), "", text("file_text"))],
        _ => vec![],
    }
}

fn read_start(call: &Value) -> Vec<Entry> {
    let (id, tool, arguments) = (text_at(call, "toolCallId"), text_at(call, "toolName"), &call["arguments"]);
    let files = read_files(&tool, arguments);
    let step = Entry::Step { call: id.clone(), tool, title: text_at(arguments, "description"), detail: main_argument(arguments) };
    let edited = (!files.is_empty()).then_some(Entry::Done { call: id, ok: true, output: String::new(), files });
    std::iter::once(step).chain(edited).collect()
}

fn read_message(message: &Value) -> Vec<Entry> {
    let more = message["toolRequests"].as_array().is_some_and(|requests| !requests.is_empty());
    say(&text_at(message, "content")).into_iter().chain([Entry::Working { on: more }]).collect()
}

pub fn read(row: &Value) -> Vec<Entry> {
    let event = &row["data"];
    match row["type"].as_str().unwrap_or_default() {
        "session.start" => event["context"]["cwd"].as_str().map(|path| Entry::Folder { path: path.into() }).into_iter().collect(),
        "user.message" => vec![Entry::User { text: shorten(text_at(event, "content").trim(), LONGEST_TEXT) }, Entry::Working { on: true }],
        "assistant.message" => read_message(event),
        "tool.execution_start" => read_start(event),
        "tool.execution_complete" => {
            let output = shorten(joined_text(&event["result"]["content"]).trim(), LONGEST_OUTPUT);
            vec![Entry::Done { call: text_at(event, "toolCallId"), ok: event["success"] != false, output, files: vec![] }]
        }
        _ => vec![],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_edit_shows_what_it_replaces() {
        let start = read(&json!({ "type": "tool.execution_start", "data": { "toolCallId": "1", "toolName": "edit", "arguments": { "path": "a.js", "old_str": "x", "new_str": "y\nz" } } }));
        let Entry::Done { files, .. } = &start[1] else { panic!() };
        assert_eq!((files[0].path.as_str(), files[0].added, files[0].removed), ("a.js", 2, 1));
    }

    #[test]
    fn a_message_without_calls_ends_the_work() {
        let message = |requests: Value| read(&json!({ "type": "assistant.message", "data": { "content": "ok", "toolRequests": requests } }));
        assert_eq!(message(json!([])).last(), Some(&Entry::Working { on: false }));
        assert_eq!(message(json!([{ "name": "view" }])).last(), Some(&Entry::Working { on: true }));
    }
}
