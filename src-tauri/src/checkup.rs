//! What the island needs from Windows and from other programs, and the ways to get what is missing.

use crate::agent_log::antigravity;
use crate::{claude, github};
use crate::installed::{find_antigravity, find_codex, find_copilot, find_program};
use crate::problem_log::{answer, note};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use windows::UI::Notifications::Management::{UserNotificationListener, UserNotificationListenerAccessStatus};
use windows::Win32::System::Threading::{CREATE_NEW_CONSOLE, CREATE_NO_WINDOW};

#[derive(serde::Serialize)]
pub struct Findings { notifications_denied: bool, installer: bool, claude: bool, github: bool, codex: bool, copilot: bool, grok: bool, grok_ready: bool, antigravity: bool }

/// The only programs the page can ask for.
#[derive(serde::Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub enum Helper { Claude, Github, Grok, Codex, Copilot, Antigravity, Ollama, VisualC }

impl Helper {
    fn package(self) -> &'static str {
        match self {
            Helper::Claude => "Anthropic.ClaudeCode",
            Helper::Github => "GitHub.cli",
            Helper::Grok => "xAI.GrokBuild",
            Helper::Codex => "OpenAI.Codex",
            Helper::Copilot => "GitHub.Copilot",
            Helper::Antigravity => "Google.AntigravityCLI",
            Helper::Ollama => "Ollama.Ollama",
            Helper::VisualC => "Microsoft.VCRedist.2015+.x64",
        }
    }

    fn official_page(self) -> &'static str {
        match self {
            Helper::Claude => "https://claude.com/product/claude-code",
            Helper::Github => "https://cli.github.com",
            Helper::Grok => "https://x.ai/cli",
            Helper::Codex => "https://github.com/openai/codex",
            Helper::Copilot => "https://github.com/github/copilot-cli",
            Helper::Antigravity => "https://antigravity.google",
            Helper::Ollama => "https://ollama.com/download",
            Helper::VisualC => "https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist",
        }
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

/// Signed in, or used before in some other way. The file with the login is never read, only seen. The folder of the
/// conversations alone says nothing: a test of Rick leaves it there also when nobody is signed in.
fn grok_was_used(kept: &Path) -> bool {
    let inside = |folder: PathBuf| std::fs::read_dir(folder).into_iter().flatten().flatten().map(|entry| entry.path());
    kept.join("auth.json").is_file() || inside(kept.join("sessions")).flat_map(inside).any(|conversation| conversation.join("updates.jsonl").is_file())
}
fn grok_is_ready() -> bool {
    std::env::var_os("XAI_API_KEY").is_some() || std::env::var_os("USERPROFILE").is_some_and(|home| grok_was_used(&Path::new(&home).join(".grok")))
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
        // Just installed, they have no folder yet; and without the program, there may be conversations of their editors.
        codex: find_codex().is_some() || keeps_folder(".codex"),
        copilot: find_copilot().is_some() || keeps_folder(".copilot"),
        grok: find_program(&["grok.exe"]).is_some() || grok_is_ready(),
        grok_ready: grok_is_ready(),
        antigravity: find_antigravity().is_some() || std::env::var_os("USERPROFILE").is_some_and(|home| antigravity::is_here(home.as_ref())),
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

fn in_a_window(program: PathBuf, arguments: &[&str]) -> Command {
    let mut command = Command::new(program);
    command.args(arguments).current_dir(std::env::temp_dir());
    command
}
/// The program signs in by itself, in its own window and the browser. Waits until that window closes.
#[tauri::command(async)]
pub fn sign_in_helper(helper: Helper) -> bool {
    let command = match helper {
        Helper::Claude => claude::command(&["auth", "login"]),
        Helper::Github => github::command(&["auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--clipboard"]),
        Helper::Grok => find_program(&["grok.exe"]).map(|program| in_a_window(program, &["login"])),
        Helper::Codex => find_codex().map(|program| in_a_window(program, &["login"])),
        // It has no order for that: opened for the first time, it asks.
        Helper::Antigravity => find_antigravity().map(|program| in_a_window(program, &[])),
        // Rick finds the sign-in of the GitHub CLI, and the other two have none.
        Helper::Copilot | Helper::Ollama | Helper::VisualC => None,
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
        assert_eq!(install_arguments(Helper::Grok)[2], "xAI.GrokBuild");
        assert!(serde_json::from_str::<Helper>("\"claude\"").is_ok() && serde_json::from_str::<Helper>("\"grok\"").is_ok());
        assert!(serde_json::from_str::<Helper>("\"anything else\"").is_err());
    }

    #[test]
    fn grok_is_not_taken_as_signed_in_for_a_folder_without_conversations() {
        let kept = std::env::temp_dir().join(format!("island-grok-used-{}", std::process::id()));
        let conversation = kept.join("sessions/D%3A%5Cshop/one");
        std::fs::create_dir_all(&conversation).unwrap();
        assert!(!grok_was_used(&kept));
        std::fs::write(conversation.join("updates.jsonl"), "").unwrap();
        assert!(grok_was_used(&kept));
        std::fs::remove_dir_all(kept.join("sessions")).unwrap();
        std::fs::write(kept.join("auth.json"), "").unwrap();
        assert!(grok_was_used(&kept));
        std::fs::remove_dir_all(&kept).unwrap();
    }

    /// Shows what is found on this computer: `cargo test this_computer -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn this_computer() {
        println!("{}", serde_json::to_string(&checkup()).unwrap());
    }
}
