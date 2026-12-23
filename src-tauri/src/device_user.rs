//! Which app holds the microphone or the camera, as Windows records it for its own privacy indicator.

use crate::mixer::friendly;
use std::path::Path;
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

const RECORD: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct DeviceUser {
    name: String,
    /// Where Windows finds the app's icon.
    file: String,
}

/// The record names apps "C:#Program Files#App#app.exe" or, when they come from the Store, "Vendor.App_hash".
fn read_name(recorded: &str) -> DeviceUser {
    if let Some((_, exe)) = recorded.rsplit_once('#') {
        return DeviceUser { name: friendly(exe), file: recorded.replace('#', "\\") };
    }
    let short = recorded.split('_').next().unwrap_or(recorded);
    let short = short.rsplit('.').next().unwrap_or(short);
    DeviceUser { name: friendly(short), file: format!("shell:AppsFolder\\{recorded}!App") }
}

fn is_running(exe: &str) -> bool {
    unsafe {
        let Ok(processes) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return false };
        let mut process = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(processes, &mut process).is_ok();
        let mut found = false;
        while more && !found {
            let length = process.szExeFile.iter().position(|&c| c == 0).unwrap_or(0);
            found = String::from_utf16_lossy(&process.szExeFile[..length]).eq_ignore_ascii_case(exe);
            more = Process32NextW(processes, &mut process).is_ok();
        }
        let _ = CloseHandle(processes);
        found
    }
}

/// An app that crashed while recording stays "in use" in the record for good, even after it is updated or removed.
fn is_leftover(recorded: &str) -> bool {
    let Some((_, exe)) = recorded.rsplit_once('#') else { return false };
    !Path::new(&recorded.replace('#', "\\")).exists() || !is_running(exe)
}

/// The island recording the screen shows its own microphone.
fn is_ours(recorded: &str) -> bool {
    std::env::current_exe().is_ok_and(|ours| recorded.replace('#', "\\").eq_ignore_ascii_case(&ours.to_string_lossy()))
}

fn app_using(apps: &RegKey) -> Option<DeviceUser> {
    let using = apps.enum_keys().flatten().find(|name| {
        let Ok(app) = apps.open_subkey(name) else { return false };
        let start: u64 = app.get_value("LastUsedTimeStart").unwrap_or(0);
        let stop: u64 = app.get_value("LastUsedTimeStop").unwrap_or(1);
        start > 0 && stop == 0 && !is_leftover(name) && !is_ours(name)
    })?;
    Some(read_name(&using))
}

/// `device` is "microphone" or "webcam".
pub fn user_of(device: &str) -> Option<DeviceUser> {
    let store_apps = RegKey::predef(HKEY_CURRENT_USER).open_subkey(RECORD).ok()?.open_subkey(device).ok()?;
    app_using(&store_apps).or_else(|| app_using(&store_apps.open_subkey("NonPackaged").ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_of_apps_that_are_gone_or_closed_do_not_count() {
        let recorded = |path: &str| path.replace('\\', "#");
        let this_test = std::env::current_exe().unwrap();
        assert!(!is_leftover(&recorded(&this_test.to_string_lossy())));
        assert!(is_leftover(&recorded(r"C:\Discord\app-1.0.9232\Discord.exe")));
        assert!(is_leftover(&recorded(concat!(env!("CARGO_MANIFEST_DIR"), "\\Cargo.toml"))));
        assert!(!is_leftover("MSTeams_8wekyb3d8bbwe"));
    }

    #[test]
    fn recorded_names_give_the_app_and_where_its_icon_is() {
        let user = |name: &str, file: &str| DeviceUser { name: name.into(), file: file.into() };
        assert_eq!(read_name("C:#Users#ana#AppData#Local#Discord#app-1.0#Discord.exe"), user("Discord", r"C:\Users\ana\AppData\Local\Discord\app-1.0\Discord.exe"));
        assert_eq!(read_name("MSTeams_8wekyb3d8bbwe"), user("Teams", r"shell:AppsFolder\MSTeams_8wekyb3d8bbwe!App"));
        assert_eq!(read_name("Microsoft.WindowsCamera_8wekyb3d8bbwe"), user("WindowsCamera", r"shell:AppsFolder\Microsoft.WindowsCamera_8wekyb3d8bbwe!App"));
    }
}
