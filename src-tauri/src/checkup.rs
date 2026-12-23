//! What the island needs from Windows and from other programs, and the ways to get what is missing.

use crate::agent_log::antigravity;
use crate::{claude, github};
use crate::installed::find_program;
use crate::problem_log::{answer, note};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use windows::UI::Notifications::Management::{UserNotificationListener, UserNotificationListenerAccessStatus};
use windows::Win32::System::Threading::{CREATE_NEW_CONSOLE, CREATE_NO_WINDOW};

#[derive(serde::Serialize)]
pub struct Findings { notifications_denied: bool, installer: bool, claude: bool, github: bool, codex: bool, copilot: bool, grok: bool, antigravity: bool }

/// The only programs the page can ask for.
#[derive(serde::Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub enum Helper { Claude, Github }

impl Helper {
    fn package(self) -> &'static str {
        match self { Helper::Claude => "Anthropic.ClaudeCode", Helper::Github => "GitHub.cli" }
    }

    fn official_page(self) -> &'static str {
        match self { Helper::Claude => "https://claude.com/product/claude-code", Helper::Github => "https://cli.github.com" }
    }
}

fn winget() -> Option<PathBuf> {
    find_program(&["winget.exe"])
}

/// The page asks the user before this: accepting the package's terms is part of what they confirm.
fn install_arguments(helper: Helper) -> Vec<&'static str> {
    vec!["install", "--id", helper.package(), "--exact", "--source", "winget", "--silent", "--disable-interactivity",
        "--accept-package-agreements", "--accept-source-agreements"]
}

fn keeps_folder(name: &str) -> bool {
    std::env::var_os("USERPROFILE").is_some_and(|home| PathBuf::from(home).join(name).is_dir())
}

/// Only looks: nothing is asked of the user and no program is started.
#[tauri::command(async)]
pub fn checkup() -> Findings {
    let access = UserNotificationListener::Current().and_then(|listener| listener.GetAccessStatus());
    Findings {
        notifications_denied: access == Ok(UserNotificationListenerAccessStatus::Denied),
        installer: winget().is_some(),
        claude: claude::find_cli().is_some(),
        github: github::find_cli().is_some(),
        codex: keeps_folder(".codex"),
        copilot: keeps_folder(".copilot"),
        grok: keeps_folder(".grok"),
        antigravity: std::env::var_os("USERPROFILE").is_some_and(|home| antigravity::is_here(home.as_ref())),
    }
}

/// Waits for the installer. False means it could not install.
#[tauri::command(async)]
pub fn install_helper(helper: Helper) -> bool {
    let Some(winget) = winget() else { return false };
    note("install", || format!("{} starts", helper.package()));
    let mut command = Command::new(winget);
    command.args(install_arguments(helper)).creation_flags(CREATE_NO_WINDOW.0).stdin(Stdio::null());
    let ended = command.output();
    note("install", || match &ended {
        Ok(said) => format!("{} ended with {}", helper.package(), answer(said.status.code(), &String::from_utf8_lossy(&said.stdout), &String::from_utf8_lossy(&said.stderr))),
        Err(e) => format!("winget did not start: {e}"),
    });
    ended.is_ok_and(|said| said.status.success())
}

/// The program signs in by itself, in its own window and the browser. Waits until that window closes.
#[tauri::command(async)]
pub fn sign_in_helper(helper: Helper) -> bool {
    let command = match helper {
        Helper::Claude => claude::command(&["auth", "login"]),
        Helper::Github => github::command(&["auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--clipboard"]),
    };
    let ended = command.map(|mut command| command.creation_flags(CREATE_NEW_CONSOLE.0).status());
    let done = matches!(&ended, Some(Ok(status)) if status.success());
    if !done {
        note("sign in", || format!("{}: {ended:?}", helper.package()));
    }
    done
}

#[tauri::command]
pub fn helper_page(helper: Helper) {
    crate::shell::open_site(helper.official_page());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installs_exactly_one_known_package() {
        let arguments = install_arguments(Helper::Claude);
        assert_eq!(arguments[..4], ["install", "--id", "Anthropic.ClaudeCode", "--exact"]);
        assert!(serde_json::from_str::<Helper>("\"claude\"").is_ok());
        assert!(serde_json::from_str::<Helper>("\"anything else\"").is_err());
    }

    /// Shows what is found on this computer: `cargo test this_computer -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn this_computer() {
        println!("{}", serde_json::to_string(&checkup()).unwrap());
    }
}
