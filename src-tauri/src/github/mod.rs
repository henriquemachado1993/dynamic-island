//! GitHub through the user's own `gh`: no token is read or stored here. Nothing is asked until the page turns it on.

mod inbox;
mod pulls;

use crate::installed::find_program;
use crate::polling;
use crate::problem_log::{answer, note};
use crate::quiet_run::{run_quietly, Said};
use std::path::PathBuf;
use std::process::Command;
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

/// Each reading starts `gh` twice. The page asks sooner, at most once a minute as GitHub wants, while checks run or its card is open.
const BETWEEN_READINGS: Duration = Duration::from_secs(180);
const PATIENCE: Duration = Duration::from_secs(30);
/// How `gh` ends when nobody is signed in.
const SIGNED_OUT: i32 = 4;
/// With GH_HOST given, it asks without an account instead of saying that there is none, and GitHub refuses with this.
const REFUSED_WITHOUT_ACCOUNT: &str = "Authenticated requests get a higher rate limit";
const SITE: &str = "https://github.com/";

pub struct Watch(Mutex<Sender<bool>>);

#[derive(serde::Serialize, Clone, Default)]
struct Reading {
    #[serde(flatten)]
    pulls: pulls::Pulls,
    /// None when only this part could not be read.
    inbox: Option<Vec<inbox::Notification>>,
    /// "no_cli", "login" or "failed" when there is nothing new to show.
    error: Option<&'static str>,
}

pub fn find_cli() -> Option<PathBuf> {
    find_program(&["gh.exe"])
}

/// The CLI with these arguments, if it is installed.
pub fn command(arguments: &[&str]) -> Option<Command> {
    let mut command = Command::new(find_cli()?);
    command.args(arguments).env("GH_NO_UPDATE_NOTIFIER", "1").current_dir(std::env::temp_dir());
    Some(command)
}

/// Out of sight, and never asking anything of the user.
pub fn ask(arguments: &[&str]) -> Option<Said> {
    let mut command = command(arguments)?;
    command.env("GH_PROMPT_DISABLED", "1").env("NO_COLOR", "1").env("GH_HOST", "github.com");
    run_quietly(command, PATIENCE)
}

fn problem(said: &Said) -> &'static str {
    let is_signed_out = said.code == Some(SIGNED_OUT) || said.err.contains("HTTP 401") || said.err.contains(REFUSED_WITHOUT_ACCOUNT);
    if is_signed_out { "login" } else { "failed" }
}

fn read() -> Reading {
    let fail = |error| Reading { error: Some(error), ..Reading::default() };
    if find_cli().is_none() {
        return fail("no_cli");
    }
    let query = format!("query={}", pulls::QUERY);
    let Some(said) = ask(&["api", "graphql", "-f", &query]) else { return fail("failed") };
    let Some(pulls) = pulls::read_pulls(&said.out) else { 
        // The answer itself has titles of pull requests: only what went wrong is noted.
        note("github", || answer(said.code, "", &said.err));
        return fail(problem(&said));
    };
    let inbox = ask(&["api", "notifications?per_page=30"]).filter(|said| said.code == Some(0)).and_then(|said| inbox::read_inbox(&said.out));
    Reading { pulls, inbox, error: None }
}

pub fn start(app: AppHandle) -> Watch {
    Watch(Mutex::new(polling::start(BETWEEN_READINGS, move || {
        let _ = app.emit("github", read());
    })))
}

/// True reads now and keeps reading; false stops.
#[tauri::command]
pub fn github_watch(watch: State<Watch>, wanted: bool) {
    let _ = watch.0.lock().unwrap().send(wanted);
}

/// The page can only open GitHub itself.
#[tauri::command]
pub fn github_open(address: String) {
    if address.starts_with(SITE) {
        crate::shell::open_site(&address);
    }
}

fn is_repository(name: &str) -> bool {
    let is_part = |part: &str| !part.is_empty() && !part.starts_with('-') && part.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c));
    name.split_once('/').is_some_and(|(owner, project)| is_part(owner) && is_part(project))
}

/// Starts the failed jobs of these runs again. False if GitHub refused any of them.
#[tauri::command(async)]
pub fn github_rerun(repository: String, runs: Vec<u64>) -> bool {
    let rerun = |run: &u64| ask(&["run", "rerun", &run.to_string(), "--failed", "--repo", &repository]).is_some_and(|said| said.code == Some(0));
    is_repository(&repository) && !runs.is_empty() && runs.iter().filter(|run| !rerun(run)).count() == 0
}

#[tauri::command(async)]
pub fn github_mark_read(id: String) -> bool {
    let is_number = !id.is_empty() && id.chars().all(|c| c.is_ascii_digit());
    is_number && ask(&["api", "--method", "PATCH", &format!("notifications/threads/{id}")]).is_some_and(|said| said.code == Some(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_repository_reaches_the_command() {
        assert!(is_repository("owner/shop-web") && is_repository("a.b/c_d"));
        assert!(!is_repository("owner") && !is_repository("--help/x") && !is_repository("a/b/c") && !is_repository("a/b --all"));
    }

    #[test]
    fn being_signed_out_is_told_apart_from_being_offline() {
        let said = |code, err: &str| Said { code: Some(code), out: String::new(), err: err.into() };
        assert_eq!(problem(&said(4, "")), "login");
        assert_eq!(problem(&said(1, "gh: Bad credentials (HTTP 401)")), "login");
        // As gh 2.108 says it on a computer where nobody ever signed in.
        assert_eq!(problem(&said(1, "gh: API rate limit exceeded for 203.0.113.7. (But here's the good news: Authenticated requests get a higher rate limit. Check out the documentation for more details.) (HTTP 403)")), "login");
        assert_eq!(problem(&said(1, "gh: API rate limit exceeded for user ID 1. (HTTP 403)")), "failed");
        assert_eq!(problem(&said(1, "error connecting to api.github.com")), "failed");
    }

    /// Reads the real account, showing only how many of each: `cargo test real_account -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_account() {
        let reading = serde_json::to_value(read()).unwrap();
        println!("error={} mine={} waiting={} inbox={}", reading["error"], reading["mine"].as_array().unwrap().len(), reading["waiting"].as_array().unwrap().len(), reading["inbox"].as_array().map_or(0, Vec::len));
        assert!(reading["error"].is_null());
    }
}
