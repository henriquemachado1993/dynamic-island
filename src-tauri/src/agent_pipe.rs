//! The private channel between the hooks of Claude Code and Codex and the island: a named pipe of this Windows user.
//! `dynamic-island.exe --agent-hook` is the hook. When the island is closed it ends at once and changes nothing.

use crate::pipe_owner::{is_from_this_user, OnlyThisUser};
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use windows::core::HSTRING;
use windows::Win32::Foundation::{ERROR_PIPE_CONNECTED, HANDLE};
use windows::Win32::Storage::FileSystem::{PIPE_ACCESS_DUPLEX, SECURITY_IDENTIFICATION};
use windows::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, PeekNamedPipe, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
};

/// The field of the event that tells which agent it came from.
pub const CALLED_BY: &str = "island_agent";
const LONGEST_EVENT: u64 = 8 * 1024 * 1024;

fn pipe_name() -> String {
    format!(r"\\.\pipe\ilha-agents-{}", std::env::var("USERNAME").unwrap_or_default())
}

/// Set on the CLI runs the island starts itself, which are not worth telling it about.
pub const OWN_RUN: &str = "ILHA_OWN_RUN";
/// Grok Build also runs the hooks of Claude Code, and sets this on them. It is followed by its files instead.
const GROK_RUN: &str = "GROK_HOOK_EVENT";
const ERROR_PIPE_BUSY: i32 = 231;

/// For an instant between two callers every end of the pipe is taken. With the island closed, another account could put
/// a pipe of its own in this place, to read the events and approve the requests: that one is left alone.
fn connect(name: &str) -> Option<File> {
    for _ in 0..10 {
        match OpenOptions::new().read(true).write(true).security_qos_flags(SECURITY_IDENTIFICATION.0).open(name) {
            Ok(pipe) => return Some(pipe).filter(is_from_this_user),
            Err(e) if e.raw_os_error() == Some(ERROR_PIPE_BUSY) => std::thread::sleep(std::time::Duration::from_millis(20)),
            Err(_) => return None,
        }
    }
    None
}

fn is_from_claude(is_set: impl Fn(&str) -> bool) -> bool {
    !is_set(OWN_RUN) && !is_set(GROK_RUN)
}

/// Who called, written into the event: the hook of Codex says so, and Claude Code's does not.
fn signed(event: &str, from_codex: bool) -> Option<String> {
    let mut event: serde_json::Value = serde_json::from_str(event).ok()?;
    let agent = if from_codex { "codex" } else { "claude" };
    event.as_object_mut()?.insert(CALLED_BY.into(), agent.into());
    // One line per message.
    Some(event.to_string() + "\n")
}

/// The hook side: passes the event on and prints the island's answer, if it gives one.
pub fn relay_event(from_codex: bool) {
    if !is_from_claude(|name| std::env::var_os(name).is_some()) {
        return;
    }
    let mut event = String::new();
    if std::io::stdin().take(LONGEST_EVENT).read_to_string(&mut event).is_err() {
        return;
    }
    let Some(line) = signed(&event, from_codex) else { return };
    let Some(mut pipe) = connect(&pipe_name()) else { return };
    if pipe.write_all(line.as_bytes()).is_err() {
        return;
    }
    let mut answer = String::new();
    if BufReader::new(pipe).read_line(&mut answer).is_ok() && !answer.trim().is_empty() {
        print!("{}", answer.trim());
        let _ = std::io::stdout().flush();
    }
}

/// One hook waiting on the other end.
pub struct Caller(File);

impl Caller {
    pub fn read_event(&self) -> Option<serde_json::Value> {
        let mut line = String::new();
        BufReader::new((&self.0).take(LONGEST_EVENT)).read_line(&mut line).ok()?;
        serde_json::from_str(&line).ok()
    }

    pub fn is_waiting(&self) -> bool {
        unsafe { PeekNamedPipe(HANDLE(self.0.as_raw_handle()), None, 0, None, None, None) }.is_ok()
    }

    pub fn answer(mut self, text: &str) {
        let _ = self.0.write_all(format!("{text}\n").as_bytes());
        // Closing before the other end has read would throw the answer away.
        let _ = self.0.sync_all();
    }
}

pub fn listen(on_call: impl Fn(Caller) + Send + Sync + Clone + 'static) {
    listen_at(pipe_name(), on_call);
}

fn listen_at(name: String, on_call: impl Fn(Caller) + Send + Sync + Clone + 'static) {
    std::thread::spawn(move || {
        let name = HSTRING::from(name);
        let Ok(access) = OnlyThisUser::new() else { return };
        loop {
            let mode = PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_REJECT_REMOTE_CLIENTS;
            let pipe = unsafe { CreateNamedPipeW(&name, PIPE_ACCESS_DUPLEX, mode, PIPE_UNLIMITED_INSTANCES, 65536, 65536, 0, Some(&access.attributes())) };
            if pipe.is_invalid() {
                return;
            }
            let caller = Caller(unsafe { File::from_raw_handle(pipe.0) });
            let joined = unsafe { ConnectNamedPipe(pipe, None) };
            if joined.is_ok() || joined.is_err_and(|e| e.code() == ERROR_PIPE_CONNECTED.to_hresult()) {
                let on_call = on_call.clone();
                std::thread::spawn(move || on_call(caller));
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_hook_talks_to_a_pipe_of_this_user() {
        let name = format!(r"\\.\pipe\island-test-{}", std::process::id());
        listen_at(name.clone(), |caller| {
            let event = caller.read_event().unwrap();
            caller.answer(event["say"].as_str().unwrap());
        });
        let mut pipe = (0..50).find_map(|_| connect(&name).or_else(|| { std::thread::sleep(std::time::Duration::from_millis(20)); None })).unwrap();
        pipe.write_all(b"{\"say\":\"hi\"}\n").unwrap();
        let mut answer = String::new();
        BufReader::new(pipe).read_line(&mut answer).unwrap();
        assert_eq!(answer, "hi\n");
    }

    #[test]
    fn who_called_is_said_by_the_hook_and_never_by_the_event() {
        let line = signed("{\"tool\": \"a\\nb\",\n \"island_agent\": \"claude\"}", true).unwrap();
        assert_eq!(line.matches('\n').count(), 1);
        assert_eq!(serde_json::from_str::<serde_json::Value>(&line).unwrap(), serde_json::json!({ "tool": "a\nb", "island_agent": "codex" }));
        assert_eq!(signed("[]", false), None);
    }

    #[test]
    fn hooks_run_by_grok_are_not_taken_for_claude() {
        assert!(is_from_claude(|_| false));
        assert!(!is_from_claude(|name| name == "GROK_HOOK_EVENT"));
        assert!(!is_from_claude(|name| name == OWN_RUN));
    }
}
