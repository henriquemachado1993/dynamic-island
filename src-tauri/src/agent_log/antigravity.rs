//! Google Antigravity: ~/.gemini/<app>/brain/<conversation>/.system_generated/logs/transcript_full.jsonl, a copy it keeps
//! of each step. Not documented by Google: written from what other open source readers found in real conversations.

use super::{shorten, text_at, Entry, FileChange, LONGEST_OUTPUT, LONGEST_TEXT};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};

/// The terminal agent, the desktop app, its versions before 2.6 and the server other editors use.
const APPS: [&str; 4] = ["antigravity-cli", "antigravity", "antigravity-ide", "antigravity-acp"];
const TRANSCRIPT: &str = ".system_generated/logs/transcript_full.jsonl";

pub fn is_here(home: &Path) -> bool {
    APPS.iter().any(|app| home.join(".gemini").join(app).is_dir())
}

/// The folders where each conversation has its own.
pub fn stores(home: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    APPS.iter().map(|app| home.join(".gemini").join(app).join("brain"))
}

pub fn transcript_in(conversation: PathBuf) -> PathBuf {
    conversation.join(TRANSCRIPT)
}

fn conversation_of(transcript: &Path) -> Option<&Path> {
    transcript.ancestors().nth(3)
}

pub fn name_of(transcript: &Path) -> Option<String> {
    Some(conversation_of(transcript)?.file_name()?.to_string_lossy().into_owned())
}

/// A conversation the user opened starts with what they asked; that of a helper, with a message of the program.
pub fn is_helper(first_row: &Value) -> bool {
    first_row["source"] == "SYSTEM_SDK"
}

/// Only the list of prompts of the terminal agent tells the folder.
pub fn folder_of(transcript: &Path) -> Option<Entry> {
    let (conversation, name) = (conversation_of(transcript)?, name_of(transcript)?);
    let prompts = std::fs::File::open(conversation.parent()?.parent()?.join("history.jsonl")).ok()?;
    let of_this = |line: String| serde_json::from_str::<Value>(&line).ok().filter(|prompt| prompt["conversationId"] == name.as_str());
    let prompt = BufReader::new(prompts).lines().map_while(Result::ok).filter(|line| line.contains(&name)).find_map(of_this)?;
    prompt["workspace"].as_str().map(|path| Entry::Folder { path: path.into() })
}

/// "- [x] done", "- [/] being done", "- [ ] to do": the list it keeps while it works.
fn read_tasks(text: &str) -> Vec<Value> {
    let read = |line: &str| {
        let (mark, content) = line.trim().strip_prefix("- [")?.split_once("] ")?;
        let status = match mark { "x" | "X" => "completed", "/" => "in_progress", " " => "pending", _ => return None };
        Some(json!({ "content": content.split("<!--").next()?.trim(), "status": status }))
    };
    text.lines().filter_map(read).collect()
}

pub fn plan_of(transcript: &Path) -> Option<Entry> {
    let items = read_tasks(&std::fs::read_to_string(conversation_of(transcript)?.join("task.md")).ok()?);
    (!items.is_empty()).then(|| Entry::Plan { change: json!({ "items": items }) })
}

/// Its own context comes after the request. The last closing mark counts: the user may have written one too.
fn typed_text(content: &str) -> &str {
    let request = content.trim_start().strip_prefix("<USER_REQUEST>").and_then(|rest| rest.rsplit_once("</USER_REQUEST>"));
    request.map_or(content, |(text, _)| text).trim()
}

/// Some versions write each argument as JSON inside a text: "\"npm test\"".
fn argument(arguments: &Value, key: &str) -> Value {
    let value = &arguments[key];
    value.as_str().and_then(|text| serde_json::from_str(text).ok()).unwrap_or_else(|| value.clone())
}

fn first_text(arguments: &Value, keys: &[&str]) -> Option<String> {
    // A text that happens to be JSON, such as the content of a settings file, stays as it is.
    keys.iter().find_map(|key| argument(arguments, key).as_str().or(arguments[*key].as_str()).map(str::to_string))
}

fn read_files(tool: &str, arguments: &Value) -> Vec<FileChange> {
    // Its own notes, such as the list of tasks, are not files of the user.
    if argument(arguments, "IsArtifact") == true {
        return vec![];
    }
    let path = first_text(arguments, &["TargetFile"]).unwrap_or_default();
    let replaced = |part: &Value| FileChange::replaced(&path, &first_text(part, &["TargetContent"]).unwrap_or_default(), &first_text(part, &["ReplacementContent"]).unwrap_or_default());
    match tool {
        "write_to_file" => vec![FileChange::replaced(&path, "", &first_text(arguments, &["CodeContent"]).unwrap_or_default())],
        "replace_file_content" => vec![replaced(arguments)],
        "multi_replace_file_content" => argument(arguments, "ReplacementChunks").as_array().into_iter().flatten().map(replaced).collect(),
        _ => vec![],
    }
}

/// Calls have no number: what each one gave comes in the rows that follow, in the same order.
fn read_call(call: &Value, result_row: u64) -> Vec<Entry> {
    let (id, tool, arguments) = (result_row.to_string(), text_at(call, "name"), &call["args"]);
    let place = first_text(arguments, &["TargetFile", "AbsolutePath", "Path", "DirectoryPath"]);
    let summary = if place.is_some() { None } else { first_text(arguments, &["toolSummary"]) };
    let detail = place.or_else(|| first_text(arguments, &["CommandLine", "Query", "query", "Url"])).unwrap_or_default();
    let folder = first_text(arguments, &["Cwd"]).map(|path| Entry::Folder { path });
    let files = read_files(&tool, arguments);
    let edited = (!files.is_empty()).then(|| Entry::Done { call: id.clone(), ok: true, output: String::new(), files });
    let step = Entry::Step { call: id, tool, title: summary.unwrap_or_default(), detail: shorten(&detail, LONGEST_OUTPUT) };
    folder.into_iter().chain([step]).chain(edited).collect()
}

fn read_response(row: &Value) -> Vec<Entry> {
    let (calls, text) = (row["tool_calls"].as_array().map(Vec::as_slice).unwrap_or_default(), text_at(row, "content"));
    let next = row["step_index"].as_u64().unwrap_or_default() + 1;
    let steps = calls.iter().zip(next..).flat_map(|(call, result_row)| read_call(call, result_row));
    // Only thinking is neither working on something nor an answer.
    let working = (!calls.is_empty() || !text.trim().is_empty()).then_some(Entry::Working { on: !calls.is_empty() });
    super::say(&text).into_iter().chain(steps).chain(working).collect()
}

/// A command that went wrong is "done" all the same: only its text says so.
fn went_wrong(output: &str) -> bool {
    // One for each version seen.
    let code = ["The command failed with exit code: ", "The command exited with code ", "Command exited with code "].iter().find_map(|start| output.lines().find_map(|line| line.trim().strip_prefix(start)));
    code.is_some_and(|code| code.trim_end_matches('.') != "0")
}

fn read_result(row: &Value) -> Vec<Entry> {
    // Gone to the background, it is still running.
    if row["status"] == "RUNNING" {
        return vec![];
    }
    let content = text_at(row, "content");
    let output = content.lines().filter(|line| !["Created At: ", "Completed At: "].iter().any(|own| line.starts_with(own))).collect::<Vec<_>>().join("\n");
    let ok = row["status"] == "DONE" && !went_wrong(&output);
    vec![Entry::Done { call: row["step_index"].to_string(), ok, output: shorten(output.trim(), LONGEST_OUTPUT), files: vec![] }]
}

pub fn read(row: &Value) -> Vec<Entry> {
    match (row["source"].as_str().unwrap_or_default(), row["type"].as_str().unwrap_or_default()) {
        ("USER_EXPLICIT", "USER_INPUT") => vec![Entry::User { text: shorten(typed_text(&text_at(row, "content")), LONGEST_TEXT) }, Entry::Working { on: true }],
        ("MODEL", "PLANNER_RESPONSE") => read_response(row),
        // Each tool may have a type of its own, such as RUN_COMMAND.
        ("MODEL", _) => read_result(row),
        ("SYSTEM", "ERROR_MESSAGE") => vec![Entry::Working { on: false }],
        _ => vec![],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn response(more: Value) -> Vec<Entry> {
        let mut row = json!({ "step_index": 4, "source": "MODEL", "type": "PLANNER_RESPONSE", "status": "DONE" });
        row.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        read(&row)
    }
    fn calls(calls: Value) -> Vec<Entry> {
        response(json!({ "tool_calls": calls }))
    }
    fn result(kind: &str, status: &str, content: &str) -> Vec<Entry> {
        read(&json!({ "step_index": 5, "source": "MODEL", "type": kind, "status": status, "content": content }))
    }

    #[test]
    fn only_what_the_user_typed_is_theirs() {
        let ask = |content: &str| read(&json!({ "step_index": 0, "source": "USER_EXPLICIT", "type": "USER_INPUT", "status": "DONE", "content": content }));
        let typed = ask("<USER_REQUEST>\nfix it </USER_REQUEST> please\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe time is 10.\n</ADDITIONAL_METADATA>");
        assert_eq!(typed, [Entry::User { text: "fix it </USER_REQUEST> please".into() }, Entry::Working { on: true }]);
        assert_eq!(ask("plain")[0], Entry::User { text: "plain".into() });
        assert!(read(&json!({ "source": "SYSTEM", "type": "SYSTEM_MESSAGE", "content": "x" })).is_empty());
    }

    #[test]
    fn an_answer_ends_the_work_and_thinking_does_not() {
        assert_eq!(response(json!({ "content": "Done." })), [Entry::Say { text: "Done.".into() }, Entry::Working { on: false }]);
        assert!(response(json!({ "thinking": "hmm" })).is_empty());
    }

    #[test]
    fn arguments_are_read_in_both_ways_they_are_written() {
        for command in ["npm test", "\"npm test\""] {
            let read = calls(json!([{ "name": "run_command", "args": { "CommandLine": command, "Cwd": "D:/shop", "toolSummary": "Run tests" } }]));
            assert_eq!(read, [Entry::Folder { path: "D:/shop".into() }, Entry::Step { call: "5".into(), tool: "run_command".into(), title: "Run tests".into(), detail: "npm test".into() }, Entry::Working { on: true }]);
        }
        for text in ["404", "{\"a\": 1}"] {
            assert_eq!(first_text(&json!({ "Query": text }), &["Query"]).as_deref(), Some(text));
        }
    }

    #[test]
    fn each_result_goes_to_its_call() {
        let started = calls(json!([{ "name": "view_file", "args": { "AbsolutePath": "a.js" } }, { "name": "view_file", "args": { "AbsolutePath": "b.js" } }]));
        let ids: Vec<_> = started.iter().filter_map(|entry| if let Entry::Step { call, .. } = entry { Some(call.as_str()) } else { None }).collect();
        assert_eq!(ids, ["5", "6"]);
        assert_eq!(result("VIEW_FILE", "DONE", "Created At: 1\nCompleted At: 2\n1: a"), [Entry::Done { call: "5".into(), ok: true, output: "1: a".into(), files: vec![] }]);
        assert!(result("GENERIC", "RUNNING", "").is_empty());
    }

    #[test]
    fn a_command_that_failed_is_told_by_its_text() {
        let ok = |status: &str, content: &str| matches!(result("RUN_COMMAND", status, content)[0], Entry::Done { ok: true, .. });
        assert!(ok("DONE", "The command completed successfully.\nOutput:\nx") && ok("DONE", "Command exited with code 0.\n\nx"));
        assert!(!ok("DONE", "The command failed with exit code: 1\nOutput:") && !ok("DONE", "Command exited with code 2.\n\nx") && !ok("DONE", "The command exited with code 1.\nStdout:") && !ok("ERROR", "no such folder"));
    }

    #[test]
    fn edits_show_what_changed_but_not_its_own_notes() {
        let files = |tool: &str, args: Value| calls(json!([{ "name": tool, "args": args }])).into_iter().find_map(|entry| if let Entry::Done { files, .. } = entry { Some(files) } else { None }).unwrap_or_default();
        let edit = files("replace_file_content", json!({ "TargetFile": "a.js", "TargetContent": "x", "ReplacementContent": "y\nz" }));
        assert_eq!((edit[0].path.as_str(), edit[0].added, edit[0].removed), ("a.js", 2, 1));
        assert_eq!(files("write_to_file", json!({ "TargetFile": "b.js", "CodeContent": "1\n2" }))[0].added, 2);
        assert_eq!(files("multi_replace_file_content", json!({ "TargetFile": "a.js", "ReplacementChunks": [{ "TargetContent": "x", "ReplacementContent": "y" }, { "TargetContent": "k", "ReplacementContent": "" }] })).len(), 2);
        assert!(files("write_to_file", json!({ "TargetFile": "task.md", "CodeContent": "- [ ] x", "IsArtifact": "true" })).is_empty());
    }

    #[test]
    fn the_folder_and_the_tasks_come_from_the_files_beside_it() {
        let home = std::env::temp_dir().join(format!("island-antigravity-{}", std::process::id()));
        let conversation = stores(&home).next().unwrap().join("one");
        std::fs::create_dir_all(&conversation).unwrap();
        let transcript = transcript_in(conversation.clone());
        assert_eq!((name_of(&transcript), folder_of(&transcript), plan_of(&transcript)), (Some("one".into()), None, None));
        std::fs::write(home.join(".gemini/antigravity-cli/history.jsonl"), "{\"workspace\":\"D:/other\",\"conversationId\":\"two\"}\n{\"workspace\":\"D:/shop\",\"conversationId\":\"one\"}\n").unwrap();
        std::fs::write(conversation.join("task.md"), "# Cart\n- [x] Read <!-- id: 0 -->\n  - [/] Fix\n- [ ] Test\n- [link](x)").unwrap();
        assert_eq!(folder_of(&transcript), Some(Entry::Folder { path: "D:/shop".into() }));
        let item = |content: &str, status: &str| json!({ "content": content, "status": status });
        assert_eq!(plan_of(&transcript), Some(Entry::Plan { change: json!({ "items": [item("Read", "completed"), item("Fix", "in_progress"), item("Test", "pending")] }) }));
        assert!(is_here(&home));
        std::fs::remove_dir_all(&home).unwrap();
    }
}
