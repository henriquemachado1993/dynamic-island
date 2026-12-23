//! Windows, Claude Code and Codex start this program by its path. When it is renamed or moved, what still
//! points to the old place is corrected as the island opens.

use crate::agent_hooks::{agent_hooks, connected_program, Hooked};
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;
use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
use winreg::RegKey;

pub const STARTED_WITH_WINDOWS: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// Where the Task Manager keeps what the user turned off.
pub const ALLOWED_TO_START: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
/// Windows lists what starts with it by name, and this was the app's.
const FORMER_NAME: &str = "Ilha";

/// The program in a command such as `"C:/Ilha/ilha.exe" --agent-hook`, quoted or not, or behind `cmd /d /c`.
pub fn program_in(command: &str) -> Option<PathBuf> {
    let command = command.strip_prefix("cmd /d /c ").unwrap_or(command);
    let end = command.to_lowercase().find(".exe")? + ".exe".len();
    Some(PathBuf::from(command[..end].trim_start_matches(['"', ' ']).replace('/', "\\")))
}

pub fn same(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().eq_ignore_ascii_case(&b.to_string_lossy())
}

/// Another copy that still exists elsewhere is left alone: it may be the one the user means.
fn is_outdated(registered: &Path, current: &Path) -> bool {
    let same_folder = registered.parent().zip(current.parent()).is_some_and(|(a, b)| same(a, b));
    !same(registered, current) && (same_folder || !registered.exists())
}

fn started_with_windows(app_name: &str) -> Option<PathBuf> {
    let command: String = RegKey::predef(HKEY_CURRENT_USER).open_subkey(STARTED_WITH_WINDOWS).ok()?.get_value(app_name).ok()?;
    program_in(&command)
}

/// The first byte is odd when it was turned off.
fn is_turned_off(state: &[u8]) -> bool {
    state.first().is_some_and(|byte| byte % 2 == 1)
}

fn rename_start_entry(app: &AppHandle, current: &Path) {
    let Some(registered) = started_with_windows(FORMER_NAME) else { return };
    if !same(&registered, current) && !is_outdated(&registered, current) {
        return;
    }
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let write = |key| user.open_subkey_with_flags(key, KEY_READ | KEY_WRITE);
    let allowed = write(ALLOWED_TO_START);
    let turned_off = allowed.as_ref().is_ok_and(|key| key.get_raw_value(FORMER_NAME).is_ok_and(|state| is_turned_off(&state.bytes)));
    // The old entry only goes once the new one is there.
    if !turned_off && app.autolaunch().enable().is_err() {
        return;
    }
    let _ = write(STARTED_WITH_WINDOWS).and_then(|key| key.delete_value(FORMER_NAME));
    let _ = allowed.and_then(|key| key.delete_value(FORMER_NAME));
}

pub fn correct_old_paths(app: AppHandle) {
    std::thread::spawn(move || {
        let Ok(current) = std::env::current_exe() else { return };
        rename_start_entry(&app, &current);
        // Turned off in the Task Manager, it stays off.
        let starts = app.autolaunch().is_enabled().unwrap_or(false);
        if starts && started_with_windows(&app.package_info().name).is_some_and(|registered| is_outdated(&registered, &current)) {
            let _ = app.autolaunch().enable();
        }
        for agent in Hooked::ALL {
            if connected_program(agent).is_some_and(|registered| is_outdated(&registered, &current)) {
                let _ = agent_hooks(agent, Some(true));
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_program_is_found_in_a_command() {
        assert_eq!(program_in(r#""D:/My Apps/ilha.exe" --agent-hook"#), Some(PathBuf::from(r"D:\My Apps\ilha.exe")));
        assert_eq!(program_in(r"D:\My Apps\Ilha.EXE "), Some(PathBuf::from(r"D:\My Apps\Ilha.EXE")));
        assert_eq!(program_in(r#"cmd /d /c "D:/My Apps/ilha.exe" --agent-hook codex"#), Some(PathBuf::from(r"D:\My Apps\ilha.exe")));
        assert_eq!(program_in("beep"), None);
    }

    #[test]
    fn what_the_task_manager_turned_off_is_recognized() {
        assert!(is_turned_off(&[3, 0, 0, 0]));
        assert!(!is_turned_off(&[2, 0, 0, 0]));
        assert!(!is_turned_off(&[]));
    }

    #[test]
    fn only_a_renamed_or_missing_program_is_corrected() {
        let current = std::env::current_exe().unwrap();
        let other_copy = Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "\\Cargo.toml"));
        assert!(!is_outdated(&PathBuf::from(current.to_string_lossy().to_uppercase()), &current));
        assert!(is_outdated(&current.with_file_name("ilha.exe"), &current));
        assert!(is_outdated(Path::new(r"C:\gone\ilha.exe"), &current));
        assert!(!is_outdated(other_copy, &current));
    }
}
