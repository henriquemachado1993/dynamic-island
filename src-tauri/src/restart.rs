//! Whether Windows waits to be restarted to finish an update.

use winreg::enums::HKEY_LOCAL_MACHINE;
use winreg::RegKey;

/// Windows leaves one of these keys while it waits, and takes it away on the restart.
const WAITING_MARKS: [&str; 2] = [
    r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired",
    r"SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending",
];

#[tauri::command]
pub fn restart_pending() -> bool {
    WAITING_MARKS.iter().any(|mark| RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(mark).is_ok())
}
