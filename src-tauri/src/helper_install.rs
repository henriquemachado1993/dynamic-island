//! Installing a program with winget, which goes on by itself when the island closes. What it says goes to a file, and
//! who it is to another, so that the island opened again finds the install where it is.

use crate::checkup::{winget, Helper};
use crate::delivery::{abandon, arrived, Arrived};
use crate::problem_log::{answer, note};
use std::fs::File;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use windows::core::Owned;
use windows::Win32::Foundation::{FILETIME, HANDLE, WAIT_TIMEOUT};
use windows::Win32::System::Threading::{
    GetExitCodeProcess, GetProcessTimes, OpenProcess, TerminateProcess, WaitForSingleObject, CREATE_NO_WINDOW, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
};

const LOOKS_EVERY_MS: u32 = 500;
const ENDS_WITHIN: Duration = Duration::from_secs(5);

/// The number of a program is given to another one later, so when it was born says whether it is still the same.
#[derive(serde::Serialize, serde::Deserialize, Clone, Copy, Debug, PartialEq)]
struct Running { helper: Helper, process: u32, born: u64 }

fn born(process: HANDLE) -> Option<u64> {
    let (mut born, mut other) = (FILETIME::default(), [FILETIME::default(); 3]);
    let [ended, kernel, user] = &mut other;
    unsafe { GetProcessTimes(process, &mut born, ended, kernel, user) }.ok()?;
    Some(u64::from(born.dwHighDateTime) << 32 | u64::from(born.dwLowDateTime))
}
fn open(process: u32) -> Option<Owned<HANDLE>> {
    unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE | PROCESS_TERMINATE, false, process).ok().map(|handle| Owned::new(handle)) }
}
fn has_ended(process: HANDLE, within: Duration) -> bool {
    unsafe { WaitForSingleObject(process, within.as_millis() as u32) != WAIT_TIMEOUT }
}

/// Where the two files are.
struct Kept(PathBuf);
impl Kept {
    fn of(app: &AppHandle) -> Option<Kept> { app.path().app_local_data_dir().ok().map(|folder| Kept(folder.join("installing"))) }
    fn said(&self) -> PathBuf { self.0.join("said.txt") }
    fn who(&self) -> PathBuf { self.0.join("running.json") }
    fn write(&self, running: Running) { let _ = std::fs::write(self.who(), serde_json::to_string(&running).unwrap_or_default()); }
    /// The one still going, if any.
    fn running(&self) -> Option<(Running, Owned<HANDLE>)> {
        let running: Running = serde_json::from_str(&std::fs::read_to_string(self.who()).ok()?).ok()?;
        let process = open(running.process).filter(|process| born(**process) == Some(running.born) && !has_ended(**process, Duration::ZERO))?;
        Some((running, process))
    }
    fn clear(&self) { let _ = std::fs::remove_dir_all(&self.0); }
}

/// The page asks the user before this: accepting the package's terms is part of what they confirm.
fn install_arguments(helper: Helper) -> Vec<&'static str> {
    vec!["install", "--id", helper.package(), "--exact", "--source", "winget", "--silent", "--disable-interactivity",
        "--accept-package-agreements", "--accept-source-agreements"]
}

/// The address of what is coming now. It is the last thing said until all of it is here, in any language of winget; what
/// a package brings along is downloaded and installed first, in the same way.
fn downloading(said: &str) -> Option<&str> {
    let last = said.trim_end().lines().last()?;
    last.split_whitespace().last().filter(|word| word.starts_with("https://") || word.starts_with("http://"))
}
fn what_it_said(file: &Path) -> String { std::fs::read(file).map(|bytes| String::from_utf8_lossy(&bytes).into_owned()).unwrap_or_default() }

/// The last address Windows was seen downloading.
static SEEN: Mutex<String> = Mutex::new(String::new());
/// Windows forgets a file as soon as it is whole, a moment before winget says that it goes on to install it.
fn is_whole(address: &str, arrived: Option<Arrived>, seen: &mut String) -> bool {
    match arrived {
        Some(Arrived { done, total }) => { *seen = address.into(); done == total }
        None => *seen == address,
    }
}
/// What is still coming, with how much of it is here.
fn coming(said: &str) -> Option<(&str, Option<Arrived>)> {
    let address = downloading(said)?;
    let arrived = arrived(address);
    (!is_whole(address, arrived, &mut SEEN.lock().unwrap_or_else(PoisonError::into_inner))).then_some((address, arrived))
}

#[derive(serde::Serialize, Clone, Copy, Debug, PartialEq)]
struct Step { is_downloading: bool, arrived: Option<Arrived> }

/// Tells the page how it goes, and says whether it was installed.
fn follow(app: &AppHandle, kept: &Kept, helper: Helper, process: HANDLE) -> bool {
    let mut told = None;
    loop {
        let has_ended = has_ended(process, Duration::from_millis(LOOKS_EVERY_MS.into()));
        let said = what_it_said(&kept.said());
        if has_ended {
            let mut code = 0;
            let is_known = unsafe { GetExitCodeProcess(process, &mut code) }.is_ok();
            note("install", || format!("{} ended with {}", helper.package(), answer(is_known.then_some(code as i32), &said, "")));
            kept.clear();
            return is_known && code == 0;
        }
        let coming = coming(&said);
        let step = Step { is_downloading: coming.is_some(), arrived: coming.and_then(|(_, arrived)| arrived) };
        if told != Some(step) { told = Some(step); let _ = app.emit("installing", step); }
    }
}

fn start(kept: &Kept, helper: Helper) -> Option<Owned<HANDLE>> {
    let winget = winget()?;
    note("install", || format!("{} starts", helper.package()));
    std::fs::create_dir_all(&kept.0).ok()?;
    // The same file may be asked for again, after being cancelled.
    SEEN.lock().unwrap_or_else(PoisonError::into_inner).clear();
    let said = File::create(kept.said()).ok()?;
    let mut command = Command::new(winget);
    command.args(install_arguments(helper)).creation_flags(CREATE_NO_WINDOW.0).stdin(Stdio::null()).stderr(said.try_clone().ok()?).stdout(said);
    let begun = command.spawn().inspect_err(|error| note("install", || format!("winget did not start: {error}"))).ok()?;
    let process = open(begun.id())?;
    if let Some(born) = born(*process) { kept.write(Running { helper, process: begun.id(), born }) }
    Some(process)
}

/// Waits for the installer. False means it could not install, or was stopped.
#[tauri::command(async)]
pub fn install_helper(app: AppHandle, helper: Helper) -> bool {
    let Some(kept) = Kept::of(&app) else { return false };
    start(&kept, helper).is_some_and(|process| follow(&app, &kept, helper, *process))
}

/// What an island closed since then was installing, if it is still going.
#[tauri::command(async)]
pub fn install_left(app: AppHandle) -> Option<Helper> {
    Kept::of(&app)?.running().map(|(running, _)| running.helper)
}
/// Goes on waiting for it, as if it had been asked for now.
#[tauri::command(async)]
pub fn install_go_on(app: AppHandle, helper: Helper) -> bool {
    let Some(kept) = Kept::of(&app) else { return false };
    kept.running().is_some_and(|(running, process)| running.helper == helper && follow(&app, &kept, helper, *process))
}

/// Only while it downloads: an installer ended halfway leaves things behind. False when it was too late.
#[tauri::command(async)]
pub fn install_stop(app: AppHandle) -> bool {
    let Some(kept) = Kept::of(&app) else { return false };
    let Some((running, process)) = kept.running() else { return false };
    let said = what_it_said(&kept.said());
    let Some((address, _)) = coming(&said) else { return false };
    let is_ended = unsafe { TerminateProcess(*process, 1) }.is_ok() && has_ended(*process, ENDS_WITHIN);
    if is_ended { abandon(address); note("install", || format!("{} stopped by the user", running.helper.package())) }
    is_ended
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installs_exactly_one_known_package() {
        let arguments = install_arguments(Helper::Claude);
        assert_eq!(arguments[..4], ["install", "--id", "Anthropic.ClaudeCode", "--exact"]);
        assert_eq!(install_arguments(Helper::Grok)[2], "xAI.GrokBuild");
    }

    #[test]
    fn it_can_only_be_stopped_while_something_downloads() {
        let begun = "Found GitHub CLI [GitHub.cli] Version 2.108.0\r\nThis application is licensed to you by its owner.\r\n";
        let coming = format!("{begun}Baixando https://github.com/cli/cli/gh.msi\r\n");
        assert_eq!(downloading(""), None);
        assert_eq!(downloading(begun), None);
        assert_eq!(downloading(&coming), Some("https://github.com/cli/cli/gh.msi"));
        assert_eq!(downloading(&format!("{coming}Successfully verified installer hash\r\nStarting package install...\r\n")), None);
        assert_eq!(downloading(&format!("{coming}Successfully installed\r\n\r\nDownloading https://x.y/second.zip\r\n")), Some("https://x.y/second.zip"));
    }

    #[test]
    fn a_file_that_is_all_here_is_no_longer_stopped() {
        let (one, two, mut seen) = ("https://x.y/one", "https://x.y/two", String::new());
        assert!(!is_whole(one, None, &mut seen), "Windows does not know it yet");
        assert!(!is_whole(one, Some(Arrived { done: 1, total: 2 }), &mut seen));
        assert!(is_whole(one, Some(Arrived { done: 2, total: 2 }), &mut seen));
        assert!(is_whole(one, None, &mut seen), "Windows has already forgotten it");
        assert!(!is_whole(two, None, &mut seen));
    }

    #[test]
    fn an_install_is_found_again_only_while_it_is_the_same_program() {
        let kept = Kept(std::env::temp_dir().join(format!("island-installing-{}", std::process::id())));
        std::fs::create_dir_all(&kept.0).unwrap();
        assert!(kept.running().is_none(), "nothing was left");
        let mut child = Command::new("ping").args(["-n", "30", "127.0.0.1"]).stdout(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0).spawn().unwrap();
        let running = Running { helper: Helper::Codex, process: child.id(), born: born(*open(child.id()).unwrap()).unwrap() };
        kept.write(running);
        assert_eq!(kept.running().map(|(running, _)| running), Some(running));
        kept.write(Running { born: running.born - 1, ..running });
        assert!(kept.running().is_none(), "another program got its number");
        kept.write(running);
        child.kill().unwrap(); child.wait().unwrap();
        assert!(kept.running().is_none(), "it has ended");
        kept.clear();
    }
}
