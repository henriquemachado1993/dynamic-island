//! Before the uninstaller deletes this program, takes out what would keep calling it: the hooks in
//! Claude Code and Codex, and the start with Windows. Whatever points to another copy is left alone.

use crate::agent_hooks::{agent_hooks, connected_program, Hooked};
use crate::own_path::{program_in, same, ALLOWED_TO_START, STARTED_WITH_WINDOWS};
use std::path::Path;
use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
use winreg::RegKey;

/// Given by the uninstaller (`installer/uninstall.nsh`).
pub const CLEAN_UP_FLAG: &str = "--clean-up";

fn starts(command: &str, program: &Path) -> bool {
    program_in(command).is_some_and(|started| same(&started, program))
}

fn stop_starting_with_windows(program: &Path) {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let open = |key| user.open_subkey_with_flags(key, KEY_READ | KEY_WRITE);
    let Ok(entries) = open(STARTED_WITH_WINDOWS) else { return };
    let ours = |name: &String| entries.get_value::<String, _>(name).is_ok_and(|command| starts(&command, program));
    let names: Vec<String> = entries.enum_values().flatten().map(|(name, _)| name).filter(ours).collect();
    for name in names {
        let _ = entries.delete_value(&name);
        let _ = open(ALLOWED_TO_START).and_then(|key| key.delete_value(&name));
    }
}

pub fn clean_up() {
    let Ok(program) = std::env::current_exe() else { return };
    stop_starting_with_windows(&program);
    for agent in Hooked::ALL {
        if connected_program(agent).is_some_and(|connected| same(&connected, &program)) {
            let _ = agent_hooks(agent, Some(false));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_starts_this_copy_is_taken_out() {
        let installed = Path::new(r"C:\Users\ana\AppData\Local\Dynamic Island\dynamic-island.exe");
        assert!(starts(r#""C:\Users\Ana\AppData\Local\Dynamic Island\dynamic-island.exe""#, installed));
        assert!(!starts(r"D:\projects\dynamic-island.exe", installed));
        assert!(!starts("notepad", installed));
    }
}
