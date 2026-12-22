//! The key combination that opens the island from anywhere, and the keyboard focus that goes with it.

use std::sync::atomic::{AtomicIsize, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State, WebviewWindow};
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_NOREPEAT};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetMessageW, IsWindow, PeekMessageW, PostThreadMessageW, SetForegroundWindow, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY,
};

const CHANGE: u32 = WM_APP + 1;

/// The window that had the keyboard before the island took it.
static BEFORE: AtomicIsize = AtomicIsize::new(0);

/// Remembers who is in front. Says whether that is already the island.
fn note_front(ours: isize) -> bool {
    let front = unsafe { GetForegroundWindow() }.0 as isize;
    if front != ours {
        BEFORE.store(front, Ordering::Relaxed);
    }
    front == ours
}

/// Windows ties a shortcut to the thread that asked for it, so one thread does all the asking.
pub struct Keys { thread: u32, answers: Mutex<Receiver<bool>> }

fn listen(app: AppHandle, island: isize, ready: Sender<u32>, answers: Sender<bool>) {
    unsafe {
        let mut message = MSG::default();
        // Looking once creates the queue the other threads post to.
        let _ = PeekMessageW(&mut message, None, 0, 0, PM_NOREMOVE);
        let _ = ready.send(GetCurrentThreadId());
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            match message.message {
                WM_HOTKEY if !crate::audio::HIDDEN.load(Ordering::Relaxed) => {
                    // Windows lets the shortcut's owner come to the front only right now, not after a round trip to the page.
                    if !note_front(island) {
                        let _ = SetForegroundWindow(HWND(island as _));
                    }
                    let _ = app.emit("hotkey", ());
                }
                CHANGE => {
                    let _ = UnregisterHotKey(None, 1);
                    let (mods, code) = (message.wParam.0 as u32, message.lParam.0 as u32);
                    let done = code == 0 || RegisterHotKey(None, 1, HOT_KEY_MODIFIERS(mods) | MOD_NOREPEAT, code).is_ok();
                    let _ = answers.send(done);
                }
                _ => {}
            }
        }
    }
}

pub fn start(app: AppHandle, island: isize) -> Keys {
    let ((ready, thread), (tx, rx)) = (channel(), channel());
    std::thread::spawn(move || listen(app, island, ready, tx));
    Keys { thread: thread.recv().unwrap_or(0), answers: Mutex::new(rx) }
}

/// Alt 1, Ctrl 2, Shift 4, Win 8. A plain letter, or one with only Shift, would be lost to every other app.
fn sensible(mods: u32, code: u32) -> bool {
    code == 0 || (mods & !15 == 0 && mods & 11 != 0 && code < 255)
}

/// Code 0 turns the shortcut off. False means another app already owns the combination.
#[tauri::command(async)]
pub fn shortcut(keys: State<Keys>, mods: u32, code: u32) -> bool {
    if !sensible(mods, code) {
        return false;
    }
    let answers = keys.answers.lock().unwrap();
    let asked = unsafe { PostThreadMessageW(keys.thread, CHANGE, WPARAM(mods as usize), LPARAM(code as isize)) };
    asked.is_ok() && answers.recv_timeout(Duration::from_secs(2)).unwrap_or(false)
}

/// Keyboard focus is off so the island never steals it, except while it is used by keyboard or a field is in use.
/// `back` returns to the app that had it.
#[tauri::command]
pub fn focusable(window: WebviewWindow, on: bool, back: bool) -> tauri::Result<()> {
    let ours = window.hwnd()?.0 as isize;
    if on {
        note_front(ours);
        window.set_focusable(true)?;
        return window.set_focus();
    }
    let front = unsafe { GetForegroundWindow() }.0 as isize;
    window.set_focusable(false)?;
    let before = HWND(BEFORE.swap(0, Ordering::Relaxed) as _);
    if back && front == ours && unsafe { IsWindow(Some(before)) }.as_bool() {
        let _ = unsafe { SetForegroundWindow(before) };
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::sensible;

    #[test]
    fn plain_keys_are_refused() {
        assert!(sensible(3, 0x20) && sensible(8, 0x4a) && sensible(0, 0));
        assert!(!sensible(0, 0x41) && !sensible(4, 0x41) && !sensible(16, 0x41));
    }
}
