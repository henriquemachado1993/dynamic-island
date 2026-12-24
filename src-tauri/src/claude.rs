//! Claude Code plan limits, read by asking the user's own CLI. No token is read or stored here.

use crate::installed::find_program;
use crate::polling;
use crate::quiet_run::{run_quietly, Said};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc::Sender;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const BETWEEN_READINGS: Duration = Duration::from_secs(900);
const PATIENCE: Duration = Duration::from_secs(60);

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

pub fn find_cli() -> Option<PathBuf> {
    find_program(&["claude.exe", "claude.cmd"]).map(|found| program_behind(&found).filter(|program| program.is_file()).unwrap_or(found))
}

/// npm installs a batch file that calls the program. A batch file takes no more than 8191 characters, too few for the
/// rules of Rick, so the program is called itself.
fn program_behind(found: &Path) -> Option<PathBuf> {
    found.extension()?.eq_ignore_ascii_case("cmd").then(|| found.with_file_name("node_modules/@anthropic-ai/claude-code/bin/claude.exe"))
}

/// The CLI with these arguments, if it is installed.
pub fn command(arguments: &[&str]) -> Option<Command> {
    let mut command = Command::new(find_cli()?);
    command.args(arguments).env(crate::agent_pipe::OWN_RUN, "1").current_dir(std::env::temp_dir());
    // Started from inside a Claude session, the child must not act as part of it.
    for (name, _) in std::env::vars_os() {
        let n = name.to_string_lossy();
        if (n.starts_with("CLAUDE") && n != "CLAUDE_CONFIG_DIR") || n.starts_with("ANTHROPIC") {
            command.env_remove(&name);
        }
    }
    Some(command)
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
    let Some(command) = command(&["-p", "/usage", "--no-session-persistence"]) else { return fail("no_cli") };
    let Some(Said { out: text, .. }) = run_quietly(command, PATIENCE) else { return fail("failed") };
    let limits = parse(&text);
    if !limits.is_empty() {
        Report { limits, error: None }
    } else if text.contains("Not logged in") || text.contains("/login") {
        fail("login")
    } else {
        fail("failed")
    }
}

/// Starting the CLI is heavy, so it refreshes every fifteen minutes and when the island asks: true asks, false stops.
pub fn start(app: AppHandle) -> Sender<bool> {
    polling::start(BETWEEN_READINGS, move || {
        let _ = app.emit("claude", read());
    })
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
    fn the_batch_file_of_npm_leads_to_the_program() {
        let npm = Path::new(r"C:\npm");
        assert_eq!(program_behind(&npm.join("claude.cmd")), Some(npm.join("node_modules/@anthropic-ai/claude-code/bin/claude.exe")));
        assert_eq!(program_behind(&npm.join("claude.exe")), None);
    }

    #[test]
    fn ignores_a_logged_out_message() {
        assert!(parse("Not logged in · Please run /login").is_empty());
    }
}
