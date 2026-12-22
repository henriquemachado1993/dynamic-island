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

/// Quick actions. Only these names are accepted.
#[tauri::command]
pub fn action(what: String) {
    let target = match what.as_str() {
        "lock" => {
            unsafe { let _ = windows::Win32::System::Shutdown::LockWorkStation(); }
            return;
        }
        "screenshot" => w!("ms-screenclip:"),
        "calculator" => w!("calculator:"),
        _ => return,
    };
    unsafe {
        ShellExecuteW(None, w!("open"), target, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL);
    }
}
