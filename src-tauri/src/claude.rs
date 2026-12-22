//! Claude Code plan limits, read by asking the user's own CLI. No token is read or stored here.

use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Clone, serde::Serialize, Debug, PartialEq)]
pub struct Limit {
    label: String,
    percent: u8,
    reset: String,
}

#[derive(Clone, serde::Serialize)]
pub struct Report {
    limits: Vec<Limit>,
    /// "no_cli", "login" or "failed" when there is nothing to show.
    error: Option<&'static str>,
}

fn find_cli() -> Option<PathBuf> {
    let home = PathBuf::from(std::env::var_os("USERPROFILE")?);
    let mut places = vec![home.join(".local/bin/claude.exe")];
    if let Some(path) = std::env::var_os("PATH") {
        places.extend(std::env::split_paths(&path).flat_map(|d| [d.join("claude.exe"), d.join("claude.cmd")]));
    }
    places.into_iter().find(|p| p.is_file())
}

/// Picks every "<label>: <n>% used · resets <when>" line, whatever the labels are.
fn parse(text: &str) -> Vec<Limit> {
    text.lines()
        .filter_map(|line| {
            let (before, after) = line.split_once("% used")?;
            let digits = before.len() - before.trim_end_matches(|c: char| c.is_ascii_digit() || c == '.').len();
            let (head, number) = before.split_at(before.len() - digits);
            let percent = number.parse::<f64>().ok()?.round().clamp(0.0, 100.0) as u8;
            let label = head.trim().trim_end_matches(':').trim().to_string();
            let reset = after.split_once("resets").map(|(_, r)| r.trim().to_string()).unwrap_or_default();
            (!label.is_empty()).then_some(Limit { label, percent, reset })
        })
        .collect()
}

fn read() -> Report {
    let fail = |error| Report { limits: vec![], error: Some(error) };
    let Some(cli) = find_cli() else { return fail("no_cli") };
    let mut command = Command::new(cli);
    command
        .args(["-p", "/usage", "--no-session-persistence"])
        .current_dir(std::env::temp_dir())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW);
    // Started from inside a Claude session, the child must not act as part of it.
    for (name, _) in std::env::vars_os() {
        let n = name.to_string_lossy();
        if (n.starts_with("CLAUDE") && n != "CLAUDE_CONFIG_DIR") || n.starts_with("ANTHROPIC") {
            command.env_remove(&name);
        }
    }
    let Ok(mut child) = command.spawn() else { return fail("failed") };
    let started = Instant::now();
    while matches!(child.try_wait(), Ok(None)) {
        if started.elapsed() > Duration::from_secs(60) {
            let _ = child.kill();
            let _ = child.wait();
            return fail("failed");
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let Ok(output) = child.wait_with_output() else { return fail("failed") };
    let text = String::from_utf8_lossy(&output.stdout);
    let limits = parse(&text);
    if !limits.is_empty() {
        Report { limits, error: None }
    } else if text.contains("Not logged in") || text.contains("/login") {
        fail("login")
    } else {
        fail("failed")
    }
}

/// Starting the CLI is heavy, so it refreshes every fifteen minutes and when the island asks.
pub fn start(app: AppHandle) -> Sender<()> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || loop {
        let _ = app.emit("claude", read());
        match rx.recv_timeout(Duration::from_secs(900)) {
            Err(RecvTimeoutError::Disconnected) => return,
            _ => while rx.try_recv().is_ok() {},
        }
    });
    tx
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_percent_and_reset() {
        let text = "Current session: 12% used · resets 3pm\nCurrent week (all models): 40.6% used\nother line";
        let got = parse(text);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0], Limit { label: "Current session".into(), percent: 12, reset: "3pm".into() });
        assert_eq!((got[1].percent, got[1].reset.as_str()), (41, ""));
    }

    #[test]
    fn ignores_a_logged_out_message() {
        assert!(parse("Not logged in · Please run /login").is_empty());
    }
}
