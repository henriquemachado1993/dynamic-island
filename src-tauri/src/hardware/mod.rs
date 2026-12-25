//! What is plugged into the computer: devices, drives and game controllers. Windows says when something changes, so
//! nothing is polled for that; free space and batteries are read again only while they matter.

mod controllers;
pub mod drives;
pub mod monitors;
mod plugged;

use plugged::Device;
use std::collections::HashSet;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use windows::Win32::Devices::DeviceAndDriverInstallation::{
    CM_Register_Notification, CM_NOTIFY_ACTION, CM_NOTIFY_EVENT_DATA, CM_NOTIFY_FILTER, CM_NOTIFY_FILTER_FLAG_ALL_INTERFACE_CLASSES,
    CM_NOTIFY_FILTER_TYPE_DEVICEINTERFACE, CR_SUCCESS, HCMNOTIFICATION,
};
use windows::Win32::System::SystemInformation::GetTickCount64;
use windows::Win32::System::WindowsProgramming::QueryUnbiasedInterruptTime;

/// One device announces several parts of itself: they are read once it goes quiet.
const SETTLES_IN: Duration = Duration::from_millis(900);
/// A drive gets its letter a moment after the device shows up.
const LETTER_COMES_IN: Duration = Duration::from_secs(5);
const DRIVES_EVERY: Duration = Duration::from_secs(10);
/// With the tab closed, only to notice a drive getting full.
const DRIVES_QUIETLY_EVERY: Duration = Duration::from_secs(600);
const BATTERIES_EVERY: Duration = Duration::from_secs(60);
/// Waking up, the computer finds every device again.
const WAKING: Duration = Duration::from_secs(15);

enum Wish { Look, Changed, Shown(bool) }

pub struct Hardware(Mutex<Sender<Wish>>);

impl Hardware {
    /// The system tab is on screen, the only place that shows free space.
    pub fn show(&self, shown: bool) {
        let _ = self.0.lock().unwrap().send(Wish::Shown(shown));
    }
}

#[derive(serde::Serialize, Clone, Default, PartialEq)]
struct Reading {
    devices: Vec<Device>,
    drives: Vec<drives::Drive>,
    controllers: Vec<controllers::Controller>,
}

#[derive(serde::Serialize, Clone)]
struct News<'a> { came: Vec<&'a Device>, left: Vec<&'a Device> }

unsafe extern "system" fn something_changed(_: HCMNOTIFICATION, context: *const core::ffi::c_void, _: CM_NOTIFY_ACTION, _: *const CM_NOTIFY_EVENT_DATA, _: u32) -> u32 {
    let wishes = unsafe { &*(context as *const Sender<Wish>) };
    let _ = wishes.send(Wish::Changed);
    0
}

/// The registration lasts as long as the app, and so does what it points to. False when Windows refused.
fn listen_to_windows(wishes: Sender<Wish>) -> bool {
    let filter = CM_NOTIFY_FILTER {
        cbSize: std::mem::size_of::<CM_NOTIFY_FILTER>() as u32,
        Flags: CM_NOTIFY_FILTER_FLAG_ALL_INTERFACE_CLASSES,
        FilterType: CM_NOTIFY_FILTER_TYPE_DEVICEINTERFACE,
        ..Default::default()
    };
    let context: *const Sender<Wish> = Box::leak(Box::new(wishes));
    let mut registration = HCMNOTIFICATION::default();
    unsafe { CM_Register_Notification(&filter, Some(context as _), Some(something_changed), &mut registration) == CR_SUCCESS }
}

/// How long the computer has slept since it started, in milliseconds.
fn time_asleep() -> u64 {
    let mut awake = 0;
    unsafe {
        let _ = QueryUnbiasedInterruptTime(&mut awake);
        GetTickCount64().saturating_sub(awake / 10_000)
    }
}

/// What came and what left. A screen turns off and on by itself, so only one never seen before is news.
fn compare<'a>(before: &'a [Device], now: &'a [Device], seen: &HashSet<String>) -> News<'a> {
    let missing_in = |list: &[Device], device: &Device| list.iter().all(|other| other.id != device.id);
    News {
        came: now.iter().filter(|d| missing_in(before, d) && !(d.is_monitor() && seen.contains(&d.id))).collect(),
        left: before.iter().filter(|d| missing_in(now, d) && !d.is_monitor()).collect(),
    }
}

/// Waits for the devices to stop changing. Says whether the page asked for a reading meanwhile, or None when the app is closing.
fn settle(wishes: &Receiver<Wish>, shown: &mut bool) -> Option<bool> {
    let mut asked = false;
    loop {
        match wishes.recv_timeout(SETTLES_IN) {
            Ok(Wish::Shown(on)) => *shown = on,
            Ok(Wish::Look) => asked = true,
            Ok(Wish::Changed) => {}
            Err(RecvTimeoutError::Timeout) => return Some(asked),
            Err(RecvTimeoutError::Disconnected) => return None,
        }
    }
}

/// A drive that just came waits for its letter, so the notice can open it.
fn wait_for_letters(now: &mut Reading, before: &[Device]) {
    let started = Instant::now();
    let lacks_letter = |now: &Reading| now.devices.iter().any(|d| d.is_drive() && before.iter().all(|o| o.id != d.id) && now.drives.iter().all(|drive| drive.device != d.id));
    while lacks_letter(now) && started.elapsed() < LETTER_COMES_IN {
        std::thread::sleep(Duration::from_millis(500));
        now.drives = drives::read();
    }
}

struct Watcher { app: AppHandle, told: Reading, seen: HashSet<String>, asleep: u64, quiet_until: Instant }

impl Watcher {
    fn tell(&mut self, now: Reading) {
        if now != self.told {
            let _ = self.app.emit("hardware", &now);
            self.told = now;
        }
    }

    /// To a page that has just opened.
    fn tell_again(&self) {
        let _ = self.app.emit("hardware", &self.told);
    }

    fn look_at_devices(&mut self) {
        let mut now = Reading { devices: plugged::read(), drives: drives::read(), controllers: controllers::read() };
        let asleep = time_asleep();
        if asleep > self.asleep + 1000 {
            (self.asleep, self.quiet_until) = (asleep, Instant::now() + WAKING);
        }
        if Instant::now() >= self.quiet_until {
            wait_for_letters(&mut now, &self.told.devices);
            let before = std::mem::take(&mut self.told.devices);
            self.tell(now.clone());
            let news = compare(&before, &now.devices, &self.seen);
            if !news.came.is_empty() || !news.left.is_empty() {
                let _ = self.app.emit("plugged", &news);
            }
        } else {
            self.tell(now);
        }
        self.seen.extend(self.told.devices.iter().map(|d| d.id.clone()));
    }

    fn look_at_drives(&mut self) {
        self.tell(Reading { drives: drives::read(), ..self.told.clone() });
    }

    fn look_at_batteries(&mut self) {
        self.tell(Reading { controllers: controllers::read(), ..self.told.clone() });
    }
}

fn watch(app: AppHandle, wishes: Receiver<Wish>) {
    let told = Reading { devices: plugged::read(), drives: drives::read(), controllers: controllers::read() };
    let seen = told.devices.iter().map(|d| d.id.clone()).collect();
    let mut watcher = Watcher { app, told, seen, asleep: time_asleep(), quiet_until: Instant::now() };
    let (mut shown, mut drives_at) = (false, Instant::now());
    loop {
        let pause = if shown { DRIVES_EVERY } else if watcher.told.controllers.is_empty() { DRIVES_QUIETLY_EVERY } else { BATTERIES_EVERY };
        match wishes.recv_timeout(pause) {
            Ok(Wish::Changed) => {
                let Some(asked) = settle(&wishes, &mut shown) else { return };
                watcher.look_at_devices();
                if asked {
                    watcher.tell_again();
                }
            }
            Ok(Wish::Look) => {
                watcher.tell_again();
            }
            Ok(Wish::Shown(on)) => {
                shown = on;
                if on {
                    watcher.look_at_drives();
                }
            }
            Err(RecvTimeoutError::Timeout) => {
                if shown || drives_at.elapsed() >= DRIVES_QUIETLY_EVERY {
                    drives_at = Instant::now();
                    watcher.look_at_drives();
                }
                if !watcher.told.controllers.is_empty() {
                    watcher.look_at_batteries();
                }
            }
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

pub fn start(app: AppHandle) -> Hardware {
    let (tx, rx) = mpsc::channel();
    if !listen_to_windows(tx.clone()) {
        crate::problem_log::note("hardware", || "Windows will not tell when devices change".into());
    }
    std::thread::spawn(move || watch(app, rx));
    Hardware(Mutex::new(tx))
}

/// The page (re)loaded and needs what is only sent on change.
#[tauri::command]
pub fn hardware(hardware: State<Hardware>) {
    let _ = hardware.0.lock().unwrap().send(Wish::Look);
}

/// "done", "busy" when something still uses it, or "failed".
#[tauri::command(async)]
pub fn eject(letter: String) -> &'static str {
    drives::eject(&letter)
}

#[tauri::command]
pub fn open_drive(letter: String) {
    if drives::is_letter(&letter) {
        crate::shell::open_path(format!("{letter}\\"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_screen_that_returns_is_not_news_and_everything_else_is() {
        let device = |id: &str, kind| Device { id: id.into(), name: String::new(), kind };
        let (mouse, screen, new_screen) = (device("m", "mouse"), device("s", "monitor"), device("n", "monitor"));
        let seen = HashSet::from(["m".to_string(), "s".to_string()]);
        let now = [mouse.clone(), screen.clone(), new_screen];
        let news = compare(&[], &now, &seen);
        assert_eq!(news.came.iter().map(|d| d.id.as_str()).collect::<Vec<_>>(), ["m", "n"]);
        let before = [mouse, screen];
        let news = compare(&before, &[], &seen);
        assert_eq!(news.left.iter().map(|d| d.id.as_str()).collect::<Vec<_>>(), ["m"]);
    }

    #[test]
    fn a_page_that_asks_while_devices_change_is_not_forgotten() {
        let (tx, rx) = mpsc::channel();
        [Wish::Look, Wish::Changed, Wish::Shown(true)].into_iter().for_each(|wish| tx.send(wish).unwrap());
        let mut shown = false;
        assert_eq!((settle(&rx, &mut shown), shown), (Some(true), true));
        assert_eq!(settle(&rx, &mut shown), Some(false));
        drop(tx);
        assert_eq!(settle(&rx, &mut shown), None);
    }

    #[test]
    fn windows_accepts_to_tell_when_something_changes() {
        assert!(listen_to_windows(mpsc::channel().0));
    }

    /// Shows what this computer has: `cargo test what_is_here -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn what_is_here() {
        let started = Instant::now();
        println!("{:#?}", plugged::read());
        println!("devices took {:?}", started.elapsed());
        let started = Instant::now();
        println!("{:#?}", drives::read());
        println!("drives took {:?}", started.elapsed());
        println!("{:#?}", controllers::read());
    }
}
