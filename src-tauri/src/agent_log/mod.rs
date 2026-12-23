//! The conversations coding agents keep on this computer, turned into one simple form for the page.
//! Each agent has its own file format, which changes without notice: what is not recognized is skipped.

pub mod antigravity;
mod claude;
mod codex;
mod copilot;
mod grok;
pub mod follow;
pub mod limits;
mod tail;

pub use follow::start;

use serde_json::Value;

const LONGEST_TEXT: usize = 12_000;
const LONGEST_OUTPUT: usize = 3_000;
const MOST_LINES: usize = 300;

#[derive(serde::Serialize, Debug, Clone, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Entry {
    User { text: String },
    /// What the agent wrote, in Markdown.
    Say { text: String },
    /// A piece of it, for agents that write one message in several rows.
    SayMore { text: String },
    Step { call: String, tool: String, title: String, detail: String },
    Done { call: String, ok: bool, output: String, files: Vec<FileChange> },
    /// Items of a plan, or a step forward in it.
    Plan { change: Value },
    Title { text: String },
    Folder { path: String },
    Working { on: bool },
}

#[derive(serde::Serialize, Debug, Clone, PartialEq)]
pub struct FileChange {
    path: String,
    added: usize,
    removed: usize,
    /// The changed parts, each line starting with "+", "-" or a space.
    lines: Vec<String>,
}

impl FileChange {
    fn new(path: &str, lines: Vec<String>) -> Self {
        let count = |mark| lines.iter().filter(|line| line.starts_with(mark)).count();
        let (added, removed) = (count('+'), count('-'));
        FileChange { path: path.to_string(), added, removed, lines: lines.into_iter().take(MOST_LINES).collect() }
    }

    fn replaced(path: &str, old: &str, new: &str) -> Self {
        let marked = |mark: char, text: &str| text.lines().map(|line| format!("{mark}{line}")).collect::<Vec<_>>();
        Self::new(path, [marked('-', old), marked('+', new)].concat())
    }
}

fn shorten(text: &str, limit: usize) -> String {
    match text.char_indices().nth(limit) {
        Some((end, _)) => format!("{}...", &text[..end]),
        None => text.to_string(),
    }
}

fn text_at(value: &Value, key: &str) -> String {
    value[key].as_str().unwrap_or_default().to_string()
}

/// Text that may come alone or in a list of parts.
fn joined_text(content: &Value) -> String {
    match content {
        Value::String(text) => text.clone(),
        Value::Array(parts) => parts.iter().filter_map(|part| part["text"].as_str()).collect::<Vec<_>>().join("\n"),
        _ => String::new(),
    }
}

fn say(text: &str) -> Option<Entry> {
    let text = text.trim();
    (!text.is_empty()).then(|| Entry::Say { text: shorten(text, LONGEST_TEXT) })
}

/// The argument that tells most about a call.
fn main_argument(input: &Value) -> String {
    let keys = ["command", "file_path", "path", "target_file", "target_directory", "pattern", "url", "query", "skill", "prompt"];
    let main = keys.iter().find_map(|key| input[*key].as_str()).map(str::to_string);
    shorten(&main.unwrap_or_else(|| if input.is_object() { input.to_string() } else { String::new() }), LONGEST_OUTPUT)
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Agent { Claude, Codex, Copilot, Grok, Antigravity }

impl Agent {
    fn read(self, row: &Value) -> Vec<Entry> {
        match self {
            Agent::Claude => claude::read(row),
            Agent::Codex => codex::read(row),
            Agent::Copilot => copilot::read(row),
            Agent::Grok => grok::read(row),
            Agent::Antigravity => antigravity::read(row),
        }
    }
}
