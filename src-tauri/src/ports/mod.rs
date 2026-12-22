//! What the user's own programs serve on this computer, such as a site on localhost:3000. Read only while the system
//! tab is open.

mod owner;

use crate::polling;
use owner::{describe, Owner};
use std::collections::BTreeMap;
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
use windows::Win32::NetworkManagement::IpHelper::{GetExtendedTcpTable, MIB_TCP6ROW_OWNER_PID, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER};
use windows::Win32::Networking::WinSock::{AF_INET, AF_INET6};

const BETWEEN_READINGS: Duration = Duration::from_secs(3);

pub struct Ports(Mutex<Sender<bool>>);

#[derive(serde::Serialize, Clone, Debug)]
struct Port {
    port: u16,
    process: u32,
    #[serde(flatten)]
    owner: Owner,
}

/// The rows of one table of Windows: how many come first, then each of them.
fn table<Row: Copy>(family: u32) -> Vec<Row> {
    let mut size = 0;
    let ask = |room: Option<*mut core::ffi::c_void>, size: &mut u32| unsafe { GetExtendedTcpTable(room, size, false, family, TCP_TABLE_OWNER_PID_LISTENER, 0) };
    if ask(None, &mut size) != ERROR_INSUFFICIENT_BUFFER.0 {
        return vec![];
    }
    // A few more may start in between.
    size += 1024;
    let mut room = vec![0u32; size as usize / 4 + 1];
    if ask(Some(room.as_mut_ptr() as _), &mut size) != 0 {
        return vec![];
    }
    let rows = unsafe { room.as_ptr().add(1) as *const Row };
    (0..room[0] as usize).map(|i| unsafe { rows.add(i).read_unaligned() }).collect()
}

/// The port comes in the order of the network, in the lower half.
fn port_number(stored: u32) -> u16 {
    u16::from_be(stored as u16)
}

/// Each port once, though most programs listen in both versions of the protocol.
fn listening() -> BTreeMap<(u16, u32), ()> {
    let old = table::<MIB_TCPROW_OWNER_PID>(AF_INET.0 as u32).into_iter().map(|row| (row.dwLocalPort, row.dwOwningPid));
    let new = table::<MIB_TCP6ROW_OWNER_PID>(AF_INET6.0 as u32).into_iter().map(|row| (row.dwLocalPort, row.dwOwningPid));
    old.chain(new).map(|(port, process)| ((port_number(port), process), ())).collect()
}

fn read() -> Vec<Port> {
    let mut known = BTreeMap::new();
    let ports = listening().into_keys().filter_map(|(port, process)| {
        let owner = known.entry(process).or_insert_with(|| describe(process)).clone()?;
        Some(Port { port, process, owner })
    });
    ports.collect()
}

pub fn start(app: AppHandle) -> Ports {
    Ports(Mutex::new(polling::start(BETWEEN_READINGS, move || {
        let _ = app.emit("ports", read());
    })))
}

/// True reads now and keeps reading; false stops.
#[tauri::command]
pub fn ports_watch(ports: State<Ports>, wanted: bool) {
    let _ = ports.0.lock().unwrap().send(wanted);
}

#[tauri::command]
pub fn open_port(port: u16) {
    crate::shell::open_site(&format!("http://localhost:{port}"));
}

/// Looks again before ending anything: that number may belong to another program by now. False when it could not.
#[tauri::command(async)]
pub fn stop_port(port: u16, process: u32) -> bool {
    listening().contains_key(&(port, process)) && describe(process).is_some_and(|owner| owner.can_stop) && owner::stop(process)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_port_opened_now_is_found_with_its_program() {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        assert!(listening().contains_key(&(port, std::process::id())));
        // The tests run from this project's folder, so they count as a program of the user's.
        assert!(read().iter().any(|found| found.port == port && found.owner.can_stop));
    }

    #[test]
    fn what_belongs_to_windows_cannot_be_ended() {
        for (port, process) in listening().into_keys().filter(|(port, _)| *port == 135 || *port == 445) {
            assert!(!stop_port(port, process));
        }
    }

    /// `cargo test ports_here -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn ports_here() {
        let started = std::time::Instant::now();
        println!("{:#?} in {:?}", read(), started.elapsed());
    }
}
