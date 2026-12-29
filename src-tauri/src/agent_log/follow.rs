//! Finds the conversations in progress and tells the page what is new in them.

use super::tail::Tail;
use super::{antigravity, codex, grok, Agent, Entry};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use windows::Win32::System::SystemInformation::GetTickCount64;

const PAUSE: Duration = Duration::from_millis(900);
const LOOK_AROUND: Duration = Duration::from_secs(4);
/// Asking when each file changed is slow with a long history. In between, only files never seen before are asked.
const LOOK_AT_ALL: Duration = Duration::from_secs(30);
/// Untouched for longer than this, a conversation is not in progress.
const RECENT: Duration = Duration::from_secs(20 * 60);
const MOST_CONVERSATIONS: usize = 8;
/// How much of what came before is shown at first.
const FIRST_ENTRIES: usize = 160;

/// Which agents to follow, and whether the page must hear everything again.
static WANTED: Mutex<(Vec<Agent>, bool)> = Mutex::new((Vec::new(), false));

#[derive(serde::Serialize, Clone)]
struct News {
    agent: Agent,
    session: String,
    entries: Vec<Entry>,
    first: bool,
    /// How long ago the last of it was written: what is read as the island opens may be from before the computer restarted.
    quiet_ms: u64,
}

struct Conversation { agent: Agent, session: String, tail: Tail, folder: String, first: bool }

fn quiet_for(path: &Path) -> Option<Duration> {
    path.metadata().and_then(|file| file.modified()).ok().map(|time| time.elapsed().unwrap_or_default())
}
fn is_recent(path: &Path) -> bool {
    quiet_for(path).is_some_and(|quiet| quiet < RECENT)
}

fn inside(folder: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(folder).into_iter().flatten().flatten().map(|entry| entry.path()).collect()
}

fn deep_inside(folder: &Path, levels: usize) -> Vec<PathBuf> {
    (0..levels).fold(vec![folder.to_path_buf()], |folders, _| folders.iter().flat_map(|folder| inside(folder)).collect())
}

fn first_row(path: &Path) -> Option<Value> {
    let mut line = String::new();
    BufReader::new(std::fs::File::open(path).ok()?).read_line(&mut line).ok()?;
    serde_json::from_str(&line).ok()
}

/// Every conversation the agent keeps.
pub fn files_of(agent: Agent, home: &Path) -> Vec<PathBuf> {
    let files: Vec<_> = match agent {
        Agent::Claude => deep_inside(&home.join(".claude/projects"), 2),
        Agent::Codex => deep_inside(&home.join(".codex/sessions"), 4),
        Agent::Copilot => inside(&home.join(".copilot/session-state")).into_iter().map(|folder| folder.join("events.jsonl")).collect(),
        Agent::Grok => deep_inside(&home.join(".grok/sessions"), 2).into_iter().map(|folder| folder.join("updates.jsonl")).collect(),
        Agent::Antigravity => antigravity::stores(home).flat_map(|store| inside(&store)).map(antigravity::transcript_in).collect(),
    };
    files.into_iter().filter(|path| path.extension().is_some_and(|end| end == "jsonl")).collect()
}

/// The ones in progress, each with its name. Those in `seen` are skipped, and all are added to it.
fn conversations_of(agent: Agent, home: &Path, seen: &mut HashSet<PathBuf>) -> Vec<(PathBuf, String)> {
    files_of(agent, home).into_iter().filter(|path| seen.insert(path.clone())).filter(|path| is_recent(path)).filter_map(|path| {
        let named = match agent {
            Agent::Antigravity => antigravity::name_of(&path)?,
            Agent::Copilot | Agent::Grok => path.parent()?.file_name()?.to_string_lossy().into_owned(),
            Agent::Claude => path.file_stem()?.to_string_lossy().into_owned(),
            Agent::Codex => codex::name_of(&path.file_stem()?.to_string_lossy()).to_string(),
        };
        Some((path, named))
    })
    .collect()
}

/// Conversations an agent has with itself, or with Rick, which the user did not open.
fn is_helper(agent: Agent, path: &Path) -> bool {
    match agent {
        Agent::Codex => first_row(path).is_some_and(|row| codex::is_helper(&row)),
        Agent::Grok => grok::is_helper(path),
        Agent::Antigravity => first_row(path).is_some_and(|row| antigravity::is_helper(&row) || row.to_string().contains(crate::rick::request::OPENING)),
        Agent::Claude | Agent::Copilot => false,
    }
}

impl Conversation {
    fn open(agent: Agent, path: PathBuf, session: String) -> Self {
        Conversation { agent, session, tail: Tail::new(path), folder: String::new(), first: true }
    }

    /// The folder is in every row of some agents; it only matters when it changes.
    fn is_news(&mut self, entry: &Entry) -> bool {
        let Entry::Folder { path } = entry else { return true };
        // Antigravity tells where each command runs, which may be deeper than where the user is.
        let changed = *path != self.folder && (self.agent != Agent::Antigravity || self.folder.is_empty());
        if !changed {
            return false;
        }
        self.folder = path.clone();
        true
    }

    /// What some agents keep in other files, and may change as the conversation goes.
    fn beside(&self, entries: &[Entry]) -> Vec<Entry> {
        let path = &self.tail.path;
        match self.agent {
            Agent::Grok if self.first || entries.contains(&Entry::Working { on: false }) => grok::about(path),
            Agent::Antigravity => {
                let folder = self.first.then(|| antigravity::folder_of(path)).flatten();
                folder.into_iter().chain(antigravity::plan_of(path)).collect()
            }
            _ => vec![],
        }
    }

    /// `awake_ms`: how long ago the computer started.
    fn news(&mut self, awake_ms: u64) -> Option<News> {
        let mut rows = self.tail.read_new().ok()?;
        if self.first && !matches!(self.agent, Agent::Grok | Agent::Antigravity) {
            // The start tells the folder, and may be out of the recent part. In the others it is the first question.
            rows.splice(0..0, first_row(&self.tail.path));
        }
        let mut entries: Vec<Entry> = rows.iter().flat_map(|row| self.agent.read(row)).collect();
        if !entries.is_empty() {
            let beside = self.beside(&entries);
            entries.splice(0..0, beside);
        }
        entries.retain(|entry| self.is_news(entry));
        if self.first {
            let kept = entries.len().saturating_sub(FIRST_ENTRIES);
            let about: Vec<_> = entries.drain(..kept).filter(|e| matches!(e, Entry::Folder { .. } | Entry::Title { .. } | Entry::Plan { .. })).collect();
            entries.splice(0..0, about);
        }
        let first = std::mem::take(&mut self.first);
        let quiet_ms = quiet_for(&self.tail.path).unwrap_or_default().as_millis() as u64;
        // Nothing goes on through a restart, whatever the last row says.
        if first && !entries.is_empty() && quiet_ms > awake_ms { entries.push(Entry::Working { on: false }) }
        (!entries.is_empty()).then(|| News { agent: self.agent, session: self.session.clone(), entries, first, quiet_ms })
    }
}

fn look_for_new(wanted: &[Agent], home: &Path, seen: &mut HashSet<PathBuf>, open: &mut HashMap<PathBuf, Conversation>) {
    open.retain(|path, conversation| wanted.contains(&conversation.agent) && is_recent(path));
    for agent in wanted {
        for (path, session) in conversations_of(*agent, home, seen) {
            if open.len() < MOST_CONVERSATIONS && !open.contains_key(&path) && !is_helper(*agent, &path) {
                open.insert(path.clone(), Conversation::open(*agent, path, session));
            }
        }
    }
}

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let Some(home) = std::env::var_os("USERPROFILE").map(PathBuf::from) else { return };
        let mut open = HashMap::new();
        let (mut looked, mut looked_at_all) = (None::<Instant>, Instant::now());
        let mut seen = HashSet::new();
        loop {
            std::thread::sleep(PAUSE);
            let (wanted, again) = {
                let mut wanted = WANTED.lock().unwrap();
                (wanted.0.clone(), std::mem::take(&mut wanted.1))
            };
            if again {
                open.clear();
                seen.clear();
                looked = None;
            }
            if wanted.is_empty() || crate::audio::HIDDEN.load(std::sync::atomic::Ordering::Relaxed) {
                continue;
            }
            if looked.is_none_or(|time| time.elapsed() > LOOK_AROUND) {
                looked = Some(Instant::now());
                if looked_at_all.elapsed() > LOOK_AT_ALL {
                    looked_at_all = Instant::now();
                    seen.clear();
                }
                look_for_new(&wanted, &home, &mut seen, &mut open);
            }
            for news in open.values_mut().filter_map(|conversation| conversation.news(unsafe { GetTickCount64() })) {
                let _ = app.emit("agent_log", news);
            }
        }
    });
}

#[tauri::command]
pub fn follow_agents(agents: Vec<Agent>) {
    *WANTED.lock().unwrap() = (agents, true);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn between_full_looks_only_new_files_are_asked() {
        let home = std::env::temp_dir().join(format!("island-follow-{}", std::process::id()));
        let folder = home.join(".claude/projects/shop");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("one.jsonl"), "{}").unwrap();
        let mut seen = HashSet::new();
        let names = |seen: &mut HashSet<PathBuf>| conversations_of(Agent::Claude, &home, seen).into_iter().map(|found| found.1).collect::<Vec<_>>();
        assert_eq!(names(&mut seen), ["one"]);
        assert!(names(&mut seen).is_empty());
        std::fs::write(folder.join("two.jsonl"), "{}").unwrap();
        assert_eq!(names(&mut seen), ["two"]);
        std::fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn what_was_going_on_before_the_computer_started_is_not_going_on() {
        let path = std::env::temp_dir().join(format!("island-follow-restart-{}.jsonl", std::process::id()));
        std::fs::write(&path, "{\"type\":\"user\",\"message\":{\"content\":\"fix it\"}}\n").unwrap();
        let minutes = |count: u64| Duration::from_secs(count * 60);
        std::fs::File::options().write(true).open(&path).unwrap().set_modified(std::time::SystemTime::now() - minutes(3)).unwrap();
        let told = |awake: u64| Conversation::open(Agent::Claude, path.clone(), "one".into()).news(minutes(awake).as_millis() as u64).unwrap();
        assert_eq!(told(60).entries.last(), Some(&Entry::Working { on: true }));
        assert_eq!(told(1).entries.last(), Some(&Entry::Working { on: false }));
        assert!((180_000..200_000).contains(&told(60).quiet_ms));
        std::fs::remove_file(&path).unwrap();
    }

    #[test]
    fn a_grok_conversation_is_found_and_its_question_told_once() {
        let home = std::env::temp_dir().join(format!("island-follow-grok-{}", std::process::id()));
        let folder = home.join(".grok/sessions/D%3A%5Cshop/one");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("summary.json"), r#"{"info":{"id":"one","cwd":"D:\\shop"},"session_summary":"Cart"}"#).unwrap();
        std::fs::write(folder.join("updates.jsonl"), "{\"params\":{\"update\":{\"sessionUpdate\":\"user_message_chunk\",\"content\":{\"type\":\"text\",\"text\":\"fix it\"}}}}\n").unwrap();
        let found = conversations_of(Agent::Grok, &home, &mut HashSet::new());
        assert_eq!((found.len(), found[0].1.as_str()), (1, "one"));
        let news = Conversation::open(Agent::Grok, found[0].0.clone(), found[0].1.clone()).news(u64::MAX).unwrap();
        assert_eq!(news.entries, [Entry::Folder { path: "D:\\shop".into() }, Entry::Title { text: "Cart".into() }, Entry::User { text: "fix it".into() }, Entry::Working { on: true }]);
        std::fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn an_antigravity_conversation_keeps_the_folder_it_started_in() {
        let home = std::env::temp_dir().join(format!("island-follow-antigravity-{}", std::process::id()));
        let path = antigravity::transcript_in(home.join(".gemini/antigravity/brain/one"));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let command = |at: u32, folder: &str| format!("{{\"step_index\":{at},\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"status\":\"DONE\",\"tool_calls\":[{{\"name\":\"run_command\",\"args\":{{\"CommandLine\":\"ls\",\"Cwd\":\"{folder}\"}}}}]}}\n");
        std::fs::write(&path, command(1, "D:/shop") + &command(3, "D:/shop/src")).unwrap();
        let found = conversations_of(Agent::Antigravity, &home, &mut HashSet::new());
        assert_eq!(found, [(path.clone(), "one".to_string())]);
        assert!(!is_helper(Agent::Antigravity, &path));
        let entries = Conversation::open(Agent::Antigravity, path, "one".into()).news(u64::MAX).unwrap().entries;
        let folders: Vec<_> = entries.iter().filter(|entry| matches!(entry, Entry::Folder { .. })).collect();
        assert_eq!(folders, [&Entry::Folder { path: "D:/shop".into() }]);
        std::fs::remove_dir_all(&home).unwrap();
    }

    /// Counts what is read from the real conversations, without showing any: `cargo test real_conversations -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_conversations() {
        let home = PathBuf::from(std::env::var_os("USERPROFILE").unwrap());
        for agent in [Agent::Claude, Agent::Codex, Agent::Copilot] {
            let started = Instant::now();
            println!("{agent:?}: {} recent, found in {:?}", conversations_of(agent, &home, &mut HashSet::new()).len(), started.elapsed());
        }
        let any = |folder: &str, levels| deep_inside(&home.join(folder), levels).into_iter().filter(|p| p.extension().is_some_and(|e| e == "jsonl")).max_by_key(|p| p.metadata().unwrap().len()).unwrap();
        for (agent, path) in [(Agent::Claude, any(".claude/projects", 2)), (Agent::Codex, any(".codex/sessions", 4)), (Agent::Copilot, any(".copilot/session-state", 2))] {
            let started = Instant::now();
            let entries = Conversation::open(agent, path, String::new()).news(u64::MAX).unwrap().entries;
            let count = |name: &str| entries.iter().filter(|e| format!("{e:?}").starts_with(name)).count();
            let files: usize = entries.iter().map(|e| if let Entry::Done { files, .. } = e { files.len() } else { 0 }).sum();
            println!("{agent:?}: user={} say={} step={} done={} plan={} files={files} in {:?}", count("User"), count("Say"), count("Step"), count("Done"), count("Plan"), started.elapsed());
        }
    }
}
