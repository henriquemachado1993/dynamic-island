//! The brightness of each screen that lets a program change it. Screens answer slowly, so they have a thread of their own.

mod built_in;
mod external;

use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

enum Wish { Read, Set(String, u8) }

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Screen {
    /// `BUILT_IN`, or the path Windows gives to the monitor.
    id: String,
    /// Empty for the laptop's own, and for a monitor that keeps no name.
    name: String,
    percent: u8,
}

const BUILT_IN: &str = "built-in";

pub struct Brightness(Mutex<Sender<Wish>>);

/// The laptop's own comes first.
fn read() -> Vec<Screen> {
    let own = built_in::read().map(|percent| Screen { id: BUILT_IN.into(), name: String::new(), percent });
    own.into_iter().chain(external::read()).collect()
}

fn set(id: &str, percent: u8) {
    if id == BUILT_IN {
        let _ = built_in::set(percent);
    } else {
        external::set(id, percent);
    }
}

/// A slider asks for many values: only the last one of each screen matters. Reading comes after them.
fn gather(first: Wish, wishes: &Receiver<Wish>) -> (Vec<(String, u8)>, bool) {
    let (mut changes, mut reads) = (Vec::<(String, u8)>::new(), false);
    for wish in std::iter::once(first).chain(wishes.try_iter()) {
        match wish {
            Wish::Read => reads = true,
            Wish::Set(id, percent) => {
                changes.retain(|(other, _)| *other != id);
                changes.push((id, percent));
            }
        }
    }
    (changes, reads)
}

pub fn start(app: AppHandle) -> Brightness {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        while let Ok(first) = rx.recv() {
            let (changes, reads) = gather(first, &rx);
            changes.iter().for_each(|(id, percent)| set(id, *percent));
            if reads {
                let _ = app.emit("brightness", read());
            }
        }
    });
    Brightness(Mutex::new(tx))
}

/// The answer comes as the event "brightness".
#[tauri::command]
pub fn read_brightness(screens: State<Brightness>) {
    let _ = screens.0.lock().unwrap().send(Wish::Read);
}

#[tauri::command]
pub fn set_brightness(screens: State<Brightness>, id: String, percent: u8) {
    let _ = screens.0.lock().unwrap().send(Wish::Set(id, percent.min(100)));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_moving_slider_only_sets_where_it_stopped_and_only_its_screen() {
        let (tx, rx) = mpsc::channel();
        let set = |id: &str, percent| Wish::Set(id.into(), percent);
        [set("desk", 80), set(BUILT_IN, 30), Wish::Read].into_iter().for_each(|wish| tx.send(wish).unwrap());
        assert_eq!(gather(set(BUILT_IN, 10), &rx), (vec![("desk".to_string(), 80), (BUILT_IN.to_string(), 30)], true));
        assert_eq!(gather(Wish::Read, &rx), (vec![], true));
    }

    #[test]
    #[ignore]
    fn screens_answer() {
        unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
        println!("{:?}", read());
    }
}
