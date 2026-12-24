//! Sleep, restart and shut down. Never forced: a program with something not saved can still hold it.

use super::places::Places;
use super::{is_rehearsal, Done, Prepared};
use serde_json::Value;
use std::time::Duration;
use windows::core::{w, Owned};
use windows::Win32::Foundation::{GetLastError, ERROR_NOT_ALL_ASSIGNED, HANDLE};
use windows::Win32::Security::{AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED, TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY};
use windows::Win32::System::Power::SetSuspendState;
use windows::Win32::System::Shutdown::{ExitWindowsEx, EWX_HYBRID_SHUTDOWN, EWX_POWEROFF, EWX_REBOOT, EXIT_WINDOWS_FLAGS, SHTDN_REASON_FLAG_PLANNED, SHTDN_REASON_MAJOR_OTHER};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

/// Long enough for the answer to be seen.
const STARTS_IN: Duration = Duration::from_millis(1500);

/// Every user may turn the computer off, but a program has to say that it will.
fn may_turn_off() -> Result<(), String> {
    let ask = || -> windows::core::Result<bool> {
        unsafe {
            let mut token = HANDLE::default();
            OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &mut token)?;
            let token = Owned::new(token);
            let mut wanted = TOKEN_PRIVILEGES { PrivilegeCount: 1, Privileges: [LUID_AND_ATTRIBUTES { Attributes: SE_PRIVILEGE_ENABLED, ..Default::default() }] };
            LookupPrivilegeValueW(None, w!("SeShutdownPrivilege"), &mut wanted.Privileges[0].Luid)?;
            AdjustTokenPrivileges(*token, false, Some(&wanted), 0, None, None)?;
            Ok(GetLastError() != ERROR_NOT_ALL_ASSIGNED)
        }
    };
    if ask().unwrap_or(false) { Ok(()) } else { Err("Windows does not let this user do it".into()) }
}

fn soon(act: impl FnOnce() + Send + 'static) -> Prepared {
    Prepared::new(Value::Null, |_| {
        may_turn_off()?;
        std::thread::spawn(move || { std::thread::sleep(STARTS_IN); if !is_rehearsal() { act() } });
        Ok(Done::plainly())
    })
}
fn leave_windows(how: EXIT_WINDOWS_FLAGS) {
    let _ = unsafe { ExitWindowsEx(how, SHTDN_REASON_MAJOR_OTHER | SHTDN_REASON_FLAG_PLANNED) };
}
pub fn sleep(_: &Value, _: Places) -> Result<Prepared, String> { Ok(soon(|| { let _ = unsafe { SetSuspendState(false, false, false) }; })) }
pub fn restart(_: &Value, _: Places) -> Result<Prepared, String> { Ok(soon(|| leave_windows(EWX_REBOOT))) }
pub fn shut_down(_: &Value, _: Places) -> Result<Prepared, String> { Ok(soon(|| leave_windows(EWX_POWEROFF | EWX_HYBRID_SHUTDOWN))) }

#[cfg(test)]
mod tests {
    use super::*;

    /// The rest is not tried: it would turn off the computer that runs the tests.
    #[test]
    fn a_user_may_turn_the_computer_off() {
        assert_eq!(may_turn_off(), Ok(()));
    }
}
