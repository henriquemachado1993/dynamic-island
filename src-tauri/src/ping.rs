//! How long the internet takes to answer. It is the only reason this sends anything, and only while the user wants to see it.

use crate::polling;
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::Win32::NetworkManagement::IpHelper::{IcmpCloseHandle, IcmpCreateFile, IcmpSendEcho, ICMP_ECHO_REPLY};

const BETWEEN_READINGS: Duration = Duration::from_secs(3);
/// Cloudflare's public address, close to almost everyone.
const ADDRESS: [u8; 4] = [1, 1, 1, 1];
const PATIENCE_MS: u32 = 1500;

pub struct Ping(Mutex<Sender<bool>>);

/// Milliseconds, or None without an answer.
fn measure(address: [u8; 4]) -> Option<u32> {
    // Room for the answer, what was sent and an error message.
    #[repr(C, align(8))]
    struct Room([u8; std::mem::size_of::<ICMP_ECHO_REPLY>() + 64]);
    let (sent, mut room) = ([0u8; 8], Room([0; std::mem::size_of::<ICMP_ECHO_REPLY>() + 64]));
    unsafe {
        let handle = IcmpCreateFile().ok()?;
        let answers = IcmpSendEcho(handle, u32::from_ne_bytes(address), sent.as_ptr() as _, sent.len() as u16, None, room.0.as_mut_ptr() as _, room.0.len() as u32, PATIENCE_MS);
        let _ = IcmpCloseHandle(handle);
        let answer = &*(room.0.as_ptr() as *const ICMP_ECHO_REPLY);
        (answers > 0 && answer.Status == 0).then_some(answer.RoundTripTime)
    }
}

pub fn start(app: AppHandle) -> Ping {
    Ping(Mutex::new(polling::start(BETWEEN_READINGS, move || {
        let _ = app.emit("ping", measure(ADDRESS));
    })))
}

/// True measures now and keeps measuring; false stops.
#[tauri::command]
pub fn ping_watch(ping: State<Ping>, wanted: bool) {
    let _ = ping.0.lock().unwrap().send(wanted);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_computer_answers_itself() {
        assert!(measure([127, 0, 0, 1]).is_some_and(|time| time < 100));
    }
}
