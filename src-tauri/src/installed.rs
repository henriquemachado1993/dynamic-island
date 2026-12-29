//! Finds programs the way a new terminal would: a program installed while the island is open is found too.

use std::ffi::OsString;
use std::path::PathBuf;
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

/// Replaces each %NAME% that exists; anything else stays as it was.
fn expand(text: &str, value_of: impl Fn(&str) -> Option<String>) -> String {
    let mut parts = text.split('%');
    let mut expanded = parts.next().unwrap_or_default().to_string();
    // After a value the closing sign is spent, so the next part is plain text.
    let mut plain = false;
    for part in parts {
        match value_of(part).filter(|_| !plain) {
            Some(value) => { expanded += &value; plain = true }
            None if plain => { expanded += part; plain = false }
            None => { expanded.push('%'); expanded += part }
        }
    }
    expanded
}

/// The user's PATH as it is now. This process only knows the one from when it started.
fn current_user_path() -> OsString {
    let stored: String = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Environment").and_then(|key| key.get_value("Path")).unwrap_or_default();
    expand(&stored, |name| std::env::var(name).ok()).into()
}

const KEEP_THEIR_NAME: [&str; 2] = ["OpenAI.Codex_", "Google.AntigravityCLI_"];

fn folders() -> Vec<PathBuf> {
    let variable = |name| std::env::var_os(name).map(PathBuf::from);
    let known = [
        variable("USERPROFILE").map(|home| home.join(".local/bin")),
        // Where xAI's own installer puts Grok Build.
        variable("USERPROFILE").map(|home| home.join(".grok/bin")),
        // Copilot comes before the PATH, where VS Code puts a program of the same name that only installs it.
        variable("LOCALAPPDATA").map(|local| local.join("GitHubCopilotCLI")),
        // Where Google's installer puts Antigravity's terminal agent.
        variable("LOCALAPPDATA").map(|local| local.join("agy/bin")),
        variable("APPDATA").map(|roaming| roaming.join("npm")),
        variable("LOCALAPPDATA").map(|local| local.join("Microsoft/WinGet/Links")),
        variable("LOCALAPPDATA").map(|local| local.join("Microsoft/WindowsApps")),
        variable("ProgramFiles").map(|programs| programs.join("GitHub CLI")),
    ];
    // Without permission to make a link, winget leaves some programs in their own folder, with the name they came with.
    let packages = variable("LOCALAPPDATA").map(|local| local.join("Microsoft/WinGet/Packages")).and_then(|all| std::fs::read_dir(all).ok()).into_iter().flatten().flatten()
        .filter(|found| KEEP_THEIR_NAME.iter().any(|id| found.file_name().to_string_lossy().starts_with(id))).map(|found| found.path());
    let paths = [std::env::var_os("PATH").unwrap_or_default(), current_user_path()];
    known.into_iter().flatten().chain(packages).chain(paths.iter().flat_map(std::env::split_paths)).collect()
}

/// The first of these file names found. Store apps are links that cannot be followed, so the link is enough.
pub fn find_program(names: &[&str]) -> Option<PathBuf> {
    let files = folders().into_iter().flat_map(|folder| names.iter().map(move |name| folder.join(name)).collect::<Vec<_>>());
    files.into_iter().find(|file| file.symlink_metadata().is_ok_and(|found| !found.is_dir()))
}

pub fn find_codex() -> Option<PathBuf> {
    find_program(&["codex.exe", "codex.cmd", "codex-x86_64-pc-windows-msvc.exe"])
}
/// The one that comes with VS Code only offers to install it.
pub fn find_copilot() -> Option<PathBuf> {
    find_program(&["copilot.exe", "copilot.cmd"]).filter(|found| !found.to_string_lossy().contains("copilot-shim"))
}
/// The terminal program of Antigravity, which is not its editor.
pub fn find_antigravity() -> Option<PathBuf> {
    find_program(&["agy.exe", "agy.cmd", "cli_windows_x64.exe"])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_names_are_replaced_and_the_rest_is_kept() {
        let value_of = |name: &str| (name == "HOME").then(|| r"C:\me".to_string());
        assert_eq!(expand(r"%HOME%\bin;D:\100%;%NONE%\x", value_of), r"C:\me\bin;D:\100%;%NONE%\x");
        assert_eq!(expand(r"C:\a;%HOME%;%HOME%\b", value_of), r"C:\a;C:\me;C:\me\b");
    }

    #[test]
    fn programs_are_found_by_name() {
        assert!(find_program(&["cmd.exe"]).is_some());
        assert!(find_program(&["no-such-program.exe"]).is_none());
    }
}
