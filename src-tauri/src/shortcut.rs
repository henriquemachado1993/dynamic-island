//! The key combinations that work from anywhere, and the keyboard focus that goes with opening the island.

use std::collections::HashSet;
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

/// While an area is being chosen the island has no keyboard, so Windows brings it these two: id, key and what it means.
const CAPTURE_KEYS: [(i32, u32, &str); 2] = [(101, 0x1b, "leave"), (102, 0x0d, "go")];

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

/// What a message to the thread carries besides the key. `front` is a shortcut that opens the island.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Wanted { id: i32, front: bool, mods: u32 }

impl Wanted {
    fn pack(self) -> usize {
        self.mods as usize | (self.front as usize) << 4 | (self.id as usize) << 8
    }

    fn unpack(packed: usize) -> Self {
        Wanted { id: (packed >> 8) as i32, front: packed >> 4 & 1 == 1, mods: packed as u32 & 15 }
    }
}

/// Windows ties a shortcut to the thread that asked for it, so one thread does all the asking.
pub struct Keys { thread: u32, answers: Mutex<Receiver<bool>> }

impl Keys {
    fn change(&self, wanted: Wanted, code: u32) -> bool {
        let answers = self.answers.lock().unwrap();
        let asked = unsafe { PostThreadMessageW(self.thread, CHANGE, WPARAM(wanted.pack()), LPARAM(code as isize)) };
        asked.is_ok() && answers.recv_timeout(Duration::from_secs(2)).unwrap_or(false)
    }

    pub fn hold_capture_keys(&self, on: bool) {
        for (id, code, _) in CAPTURE_KEYS {
            self.change(Wanted { id, front: false, mods: 0 }, if on { code } else { 0 });
        }
    }
}

fn listen(app: AppHandle, island: isize, ready: Sender<u32>, answers: Sender<bool>) {
    unsafe {
        let mut message = MSG::default();
        // Looking once creates the queue the other threads post to.
        let _ = PeekMessageW(&mut message, None, 0, 0, PM_NOREMOVE);
        let _ = ready.send(GetCurrentThreadId());
        let mut to_front = HashSet::new();
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            match message.message {
                WM_HOTKEY => {
                    let id = message.wParam.0 as i32;
                    if let Some((_, _, name)) = CAPTURE_KEYS.iter().find(|key| key.0 == id) {
                        let _ = app.emit("capture_key", name);
                        continue;
                    }
                    let front = to_front.contains(&id);
                    // Over a full screen app nothing can be opened, but the microphone can still be muted.
                    if front && crate::audio::HIDDEN.load(Ordering::Relaxed) {
                        continue;
                    }
                    // Windows lets the shortcut's owner come to the front only right now, not after a round trip to the page.
                    if front && !note_front(island) {
                        let _ = SetForegroundWindow(HWND(island as _));
                    }
                    let _ = app.emit("hotkey", id);
                }
                CHANGE => {
                    let (Wanted { id, front, mods }, code) = (Wanted::unpack(message.wParam.0), message.lParam.0 as u32);
                    let _ = UnregisterHotKey(None, id);
                    if front { to_front.insert(id) } else { to_front.remove(&id) };
                    let done = code == 0 || RegisterHotKey(None, id, HOT_KEY_MODIFIERS(mods) | MOD_NOREPEAT, code).is_ok();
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

const PRINT_SCREEN: u32 = 0x2c;

/// Alt 1, Ctrl 2, Shift 4, Win 8. A plain letter, or one with only Shift, would be lost to every other app. Print
/// Screen is made for this, so it goes alone.
fn sensible(mods: u32, code: u32) -> bool {
    code == 0 || (code == PRINT_SCREEN && mods & !15 == 0) || (mods & !15 == 0 && mods & 11 != 0 && code < 255)
}

/// Code 0 turns the shortcut off. False means another app already owns the combination.
#[tauri::command(async)]
pub fn shortcut(keys: State<Keys>, id: u8, front: bool, mods: u32, code: u32) -> bool {
    if !sensible(mods, code) {
        return false;
    }
    keys.change(Wanted { id: id as i32, front, mods }, code)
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
    use super::{sensible, Wanted};

    #[test]
    fn a_shortcut_reaches_the_thread_whole() {
        for wanted in [Wanted { id: 1, front: true, mods: 9 }, Wanted { id: 5, front: false, mods: 15 }] {
            assert_eq!(Wanted::unpack(wanted.pack()), wanted);
        }
    }

    #[test]
    fn plain_keys_are_refused() {
        assert!(sensible(3, 0x20) && sensible(8, 0x4a) && sensible(0, 0) && sensible(0, 0x2c) && sensible(4, 0x2c));
        assert!(!sensible(0, 0x41) && !sensible(4, 0x41) && !sensible(16, 0x41));
    }
}
