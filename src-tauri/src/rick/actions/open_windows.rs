//! The windows on the desktop, by the name of their program. Their titles are never told: they show pages and messages.

use super::places::Places;
use super::plain_words::same_name;
use super::programs::closest;
use super::{text, Done, Prepared};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use windows::core::{w, BOOL, HSTRING};
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, GetClassNameW, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowTextLengthW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, PostMessageW, SetForegroundWindow, ShowWindow,
    ShowWindowAsync, SwitchToThisWindow, GWL_EXSTYLE, GW_OWNER, SW_MINIMIZE, SW_RESTORE, WM_CLOSE, WS_EX_TOOLWINDOW,
};

const CLOSES_WITHIN: Duration = Duration::from_secs(3);
/// The desktop and the taskbar are windows too.
const OF_WINDOWS: &[&str] = &["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"];

#[derive(Clone, Debug)]
struct Window { handle: isize, program: String }
impl Window { fn handle(&self) -> HWND { HWND(self.handle as _) } }

pub fn class_of(window: HWND) -> String {
    let mut text = [0u16; 128];
    let length = unsafe { GetClassNameW(window, &mut text) } as usize;
    String::from_utf16_lossy(&text[..length])
}
fn process_of(window: HWND) -> u32 {
    // Apps of the Store live inside a frame that belongs to Windows.
    let inside = if class_of(window) == "ApplicationFrameWindow" { unsafe { FindWindowExW(Some(window), None, w!("Windows.UI.Core.CoreWindow"), None) }.ok() } else { None };
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(inside.unwrap_or(window), Some(&mut process)) };
    process
}
/// "Google Chrome", as its maker wrote in the file.
fn described(file: &str) -> Option<String> {
    let file = HSTRING::from(file);
    unsafe {
        let size = GetFileVersionInfoSizeW(&file, None);
        let mut about = vec![0u8; size as usize];
        GetFileVersionInfoW(&file, None, size, about.as_mut_ptr() as _).ok()?;
        let ask = |what: &str| -> Option<(*mut core::ffi::c_void, u32)> {
            let (mut found, mut length) = (std::ptr::null_mut(), 0);
            VerQueryValueW(about.as_ptr() as _, &HSTRING::from(what), &mut found, &mut length).as_bool().then_some((found, length)).filter(|(_, length)| *length > 0)
        };
        let (language, _) = ask(r"\VarFileInfo\Translation")?;
        let [country, letters] = *(language as *const [u16; 2]);
        let (words, length) = ask(&format!(r"\StringFileInfo\{country:04x}{letters:04x}\FileDescription"))?;
        let words = String::from_utf16_lossy(std::slice::from_raw_parts(words as *const u16, length as usize));
        Some(words.trim_end_matches('\0').trim().to_string()).filter(|words| !words.is_empty())
    }
}
pub fn is_of_the_user(window: HWND) -> bool {
    let mut cloaked = 0u32;
    unsafe {
        let _ = DwmGetWindowAttribute(window, DWMWA_CLOAKED, &mut cloaked as *mut _ as _, 4);
        IsWindowVisible(window).as_bool() && cloaked == 0 && GetWindowTextLengthW(window) > 0 && GetWindow(window, GW_OWNER).map_or(true, |owner| owner.is_invalid()) && GetWindowLongW(window, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 == 0 && !OF_WINDOWS.contains(&class_of(window).as_str())
    }
}
/// The one in front comes first.
fn on_screen() -> Vec<Window> {
    unsafe extern "system" fn collect(window: HWND, found: LPARAM) -> BOOL {
        if is_of_the_user(window) { unsafe { (*(found.0 as *mut Vec<HWND>)).push(window) } }
        BOOL(1)
    }
    let mut handles: Vec<HWND> = vec![];
    let _ = unsafe { EnumWindows(Some(collect), LPARAM(&mut handles as *mut _ as isize)) };
    handles.into_iter().filter_map(|handle| {
        let process = process_of(handle);
        if process == std::process::id() { return None }
        let file = crate::games::file_of_process(process)?;
        let program = described(&file).unwrap_or_else(|| crate::mixer::friendly(file.rsplit('\\').next().unwrap_or_default()));
        Some(Window { handle: handle.0 as isize, program })
    }).collect()
}

/// The one the user is looking at, which is never the island.
pub struct FrontWindow { pub handle: isize, pub process: u32, pub program: String, pub file: String }
pub fn front_window() -> Option<FrontWindow> {
    let window = on_screen().into_iter().find(|window| !unsafe { IsIconic(window.handle()) }.as_bool())?;
    let process = process_of(window.handle());
    Some(FrontWindow { handle: window.handle, process, file: crate::games::file_of_process(process)?, program: window.program })
}

fn names(windows: &[Window]) -> Vec<String> {
    let mut names: Vec<String> = vec![];
    for window in windows { if !names.contains(&window.program) { names.push(window.program.clone()) } }
    names
}
/// All the windows of the program asked for.
fn of_program(asked: &str) -> Result<(String, Vec<Window>), String> {
    let windows = on_screen();
    let name = closest(&names(&windows), asked, |name| name).map_err(|why| format!("{why}. Only programs with an open window count: windows.list says which"))?.clone();
    Ok((name.clone(), windows.into_iter().filter(|window| window.program == name).collect()))
}

pub fn list(_: &Value, _: Places) -> Result<Prepared, String> {
    Ok(Prepared::new(Value::Null, |_| Ok(Done::telling(json!({ "programs_with_windows": names(&on_screen()) })))))
}

fn bring_forward(window: HWND) -> bool {
    unsafe {
        if IsIconic(window).as_bool() { let _ = ShowWindow(window, SW_RESTORE); }
        // Windows only lets whoever the user is using choose what is in front.
        if !SetForegroundWindow(window).as_bool() || GetForegroundWindow() != window { SwitchToThisWindow(window, true) }
        std::thread::sleep(Duration::from_millis(80));
        GetForegroundWindow() == window
    }
}
/// Whether a window of the program with this very name was there, and is in front now.
pub fn comes_to_front(program: &str) -> bool { on_screen().iter().find(|window| same_name(&window.program, program)).is_some_and(|window| bring_forward(window.handle())) }
pub fn show(input: &Value, _: Places) -> Result<Prepared, String> {
    let (name, windows) = of_program(text(input, "name"))?;
    Ok(Prepared::new(json!({ "name": name }), move |_| {
        if windows.first().is_some_and(|window| bring_forward(window.handle())) { Ok(Done::plainly()) } else { Err("Windows did not let it come to the front".into()) }
    }))
}

/// Without a name, every window.
pub fn minimize(input: &Value, _: Places) -> Result<Prepared, String> {
    let asked = text(input, "name");
    let (name, windows) = if asked.is_empty() { (String::new(), on_screen()) } else { of_program(asked)? };
    let shown: Vec<_> = windows.into_iter().filter(|window| !unsafe { IsIconic(window.handle()) }.as_bool()).collect();
    if shown.is_empty() { return Err("it is already minimized".into()) }
    Ok(Prepared::new(json!({ "name": name, "windows": shown.len() }), move |_| {
        for window in &shown { let _ = unsafe { ShowWindowAsync(window.handle(), SW_MINIMIZE) }; }
        Ok(Done::plainly().with_undo(move || {
            // The one that was in front is the last to come back.
            for window in shown.iter().rev() { let _ = unsafe { ShowWindowAsync(window.handle(), SW_RESTORE) }; }
            Ok(())
        }))
    }))
}

/// Asks it to close, as its X does. Apps of the Store leave a hidden window behind, which does not count as open. It may still ask the user what to do with what was not saved.
pub fn close(input: &Value, _: Places) -> Result<Prepared, String> {
    let (name, windows) = of_program(text(input, "name"))?;
    Ok(Prepared::new(json!({ "name": name, "windows": windows.len() }), move |_| {
        let was_asked = windows.iter().filter(|window| unsafe { PostMessageW(Some(window.handle()), WM_CLOSE, WPARAM(0), LPARAM(0)) }.is_ok()).count();
        if was_asked == 0 { return Err("Windows did not let it be closed: it may run as an administrator".into()) }
        let started = Instant::now();
        let is_open = || windows.iter().any(|window| is_of_the_user(window.handle()));
        while is_open() && started.elapsed() < CLOSES_WITHIN { std::thread::sleep(Duration::from_millis(50)) }
        Ok(Done::telling(if is_open() { "asked to close, but it is still open: it may be asking the user to save something. Say so".into() } else { "done".into() }))
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_says_its_name_as_people_know_it() {
        let windows = std::env::var("WINDIR").unwrap();
        assert!(described(&format!(r"{windows}\explorer.exe")).unwrap().contains("Explor"));
        assert!(described(r"C:\none.exe").is_none());
    }

    #[test]
    fn a_program_without_a_window_cannot_be_closed() {
        assert!(close(&json!({ "name": "no such program" }), Places::here().unwrap()).is_err());
        assert!(!on_screen().iter().any(|window| window.program.is_empty()));
    }

    /// Opens a real program, already minimized so that it takes nothing from whoever is using the computer:
    /// `cargo test a_real_program -- --ignored`.
    #[test]
    #[ignore]
    fn a_real_program_is_closed_and_says_so() {
        use std::os::windows::process::CommandExt;
        let before = names(&on_screen());
        std::process::Command::new("cmd").raw_arg("/c start /min charmap.exe").status().unwrap();
        std::thread::sleep(Duration::from_secs(2));
        let opened = names(&on_screen()).into_iter().find(|name| !before.contains(name)).unwrap();
        let ask = || close(&json!({ "name": opened }), Places::here().unwrap());
        assert_eq!((ask().unwrap().act)(&crate::rick::minds::Stop::default()).unwrap().result, "done");
        assert!(ask().is_err());
    }

    /// By the name in the Start menu, whose language is the one of Windows: `cargo test opens_by_its_name -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn a_real_program_opens_by_its_name() {
        let stop = crate::rick::minds::Stop::default();
        let found = ["mapa de caracteres", "character map"].into_iter().find_map(super::super::programs::surely).expect("no Character Map here");
        let name = found.prepared.facts["name"].clone();
        println!("{name}: {:?}", (found.prepared.act)(&stop).map(|done| done.result));
        std::thread::sleep(Duration::from_secs(2));
        println!("open now: {:?}", names(&on_screen()));
        (close(&json!({ "name": name }), Places::here().unwrap()).unwrap().act)(&stop).map(|_| ()).unwrap();
    }
}
