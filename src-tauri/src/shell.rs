use std::path::PathBuf;
use std::process::Command;
use tauri::WebviewWindow;
use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_FILENAME};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

#[tauri::command]
pub fn open_path(path: String) {
    if PathBuf::from(&path).exists() {
        unsafe {
            ShellExecuteW(None, w!("open"), &HSTRING::from(path), PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL);
        }
    }
}

#[tauri::command]
pub fn reveal_path(path: String) {
    use std::os::windows::process::CommandExt;
    if PathBuf::from(&path).exists() {
        let _ = Command::new("explorer.exe").raw_arg(format!("/select,\"{path}\"")).spawn();
    }
}

/// Starts a native drag so shelf files can be dropped into another app.
#[tauri::command]
pub fn drag_out(window: WebviewWindow, paths: Vec<PathBuf>) {
    let files: Vec<_> = paths.into_iter().filter(|p| p.exists()).collect();
    if files.is_empty() {
        return;
    }
    let target = window.clone();
    let _ = window.run_on_main_thread(move || {
        let _ = drag::start_drag(
            &target,
            drag::DragItem::Files(files),
            drag::Image::Raw(include_bytes!("../icons/32x32.png").to_vec()),
            |_, _| {},
            drag::Options::default(),
        );
    });
}

#[tauri::command]
pub fn copy_text(text: String) -> Result<(), String> {
    arboard::Clipboard::new()
        .and_then(|mut c| c.set_text(text))
        .map_err(|e| e.to_string())
}

/// The alarm for a finished timer. Windows falls back to its default sound if the file is gone.
#[tauri::command]
pub fn alarm(on: bool) {
    let folder = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".into());
    let file = HSTRING::from(format!(r"{folder}\Media\Alarm01.wav"));
    unsafe {
        let _ = if on { PlaySoundW(&file, None, SND_FILENAME | SND_ASYNC) } else { PlaySoundW(PCWSTR::null(), None, SND_ASYNC) };
    }
}

/// One short sound, for a break while playing.
#[tauri::command]
pub fn chime() {
    let folder = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".into());
    unsafe {
        let _ = PlaySoundW(&HSTRING::from(format!(r"{folder}\Media\chimes.wav")), None, SND_FILENAME | SND_ASYNC);
    }
}

/// Addresses come from this program, or were checked by `open_link`.
pub fn open_site(address: &str) { opens(address); }
/// The same, for who has to tell when Windows could not.
pub fn opens(address: &str) -> bool {
    const IT_WORKED: isize = 32;
    unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(address), PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL) }.0 as isize > IT_WORKED
}

/// A link written in a note. Only web pages: anything else could start a program.
#[tauri::command]
pub fn open_link(address: String) {
    if is_web_page(&address) {
        open_site(&address);
    }
}

fn is_web_page(address: &str) -> bool {
    let site = address.strip_prefix("https://").or_else(|| address.strip_prefix("http://"));
    site.is_some_and(|site| site.starts_with(|c: char| c.is_alphanumeric()) && !site.contains(|c: char| c.is_whitespace() || c.is_control() || c == '"'))
}

/// An address in a program chosen by the user, and nothing else after it. Who calls checks both.
pub fn opens_with(program: &str, address: &str) -> bool {
    const IT_WORKED: isize = 32;
    unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(program), &HSTRING::from(address), PCWSTR::null(), SW_SHOWNORMAL) }.0 as isize > IT_WORKED
}

/// A page of the Windows settings, such as "privacy-location".
pub fn open_settings(page: &str) {
    open_site(&format!("ms-settings:{page}"));
}

/// Quick actions. Only these names are accepted.
#[tauri::command]
pub fn action(what: String) {
    let target = match what.as_str() {
        "lock" => {
            unsafe { let _ = windows::Win32::System::Shutdown::LockWorkStation(); }
            return;
        }
        "storage" => w!("ms-settings:storagesense"),
        _ => return,
    };
    unsafe {
        ShellExecuteW(None, w!("open"), target, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL);
    }
}

#[cfg(test)]
mod tests {
    use super::is_web_page;

    #[test]
    fn a_note_opens_web_pages_and_nothing_else() {
        assert!(is_web_page("https://github.com/a?b=c#d"));
        assert!(is_web_page("http://localhost:3000"));
        for address in ["file:///C:/Windows/notepad.exe", "C:\\Windows\\notepad.exe", "ms-settings:privacy", "https://", "https:// x", "javascript:alert(1)", "https://a\" b"] {
            assert!(!is_web_page(address), "{address}");
        }
    }
}
