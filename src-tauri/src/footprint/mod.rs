//! How much of the computer the island takes, with everything it opens for Rick: hearing, voice, AI and connections.
//! Read only while its page of the system tab is on screen.

mod disk;
mod processes;
pub mod roles;

use crate::polling;
use crate::rick::minds::ollama;
use processes::{Process, Spent};
use roles::Role;
use std::collections::{BTreeMap, HashMap};
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

const BETWEEN_READINGS: Duration = Duration::from_secs(2);
/// An older reading is from another visit to the page, and says nothing about now.
const TOO_OLD: Duration = Duration::from_secs(6);

pub struct Footprint(Mutex<Sender<bool>>);

/// `cpu` is the share of the whole computer, and needs two readings.
#[derive(serde::Serialize, Clone, Debug, PartialEq)]
struct Part { role: Role, name: String, memory: u64, cpu: Option<f64> }

#[derive(serde::Serialize, Clone, Debug)]
struct Reading { total: u64, used: u64, parts: Vec<Part>, card_memory: u64 }

/// The processor time of each program, by its number and when it started: Windows gives the same number again later.
type Times = HashMap<(u32, u64), u64>;
struct Before { at: Instant, times: Times }

pub fn memory_of_computer() -> (u64, u64) {
    let mut memory = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    if unsafe { GlobalMemoryStatusEx(&mut memory) }.is_err() { return (0, 0) }
    (memory.ullTotalPhys, memory.ullTotalPhys - memory.ullAvailPhys)
}

/// Joins the programs that play the same part. One not seen in the reading before has nothing to compare with yet.
fn add_up(spent: &[(Role, String, Spent)], before: Option<(&Times, Duration)>, cores: u32) -> Vec<Part> {
    let mut parts = BTreeMap::<(Role, String), Part>::new();
    for (role, name, one) in spent {
        let part = parts.entry((*role, name.clone())).or_insert_with(|| Part { role: *role, name: name.clone(), memory: 0, cpu: before.map(|_| 0.0) });
        part.memory += one.memory;
        if let (Some(cpu), Some((times, passed))) = (part.cpu.as_mut(), before) {
            let worked = times.get(&(one.process, one.started)).map_or(0, |time| one.time.saturating_sub(*time));
            // Windows counts in tenths of a microsecond.
            *cpu += worked as f64 / 1e7 / passed.as_secs_f64().max(0.001) / f64::from(cores.max(1)) * 100.0;
        }
    }
    parts.into_values().collect()
}

/// Run by a server in another system, such as WSL, the model has no program here to measure: its row still tells of the card.
fn with_model(mut parts: Vec<Part>, model: Option<&str>) -> Vec<Part> {
    if let Some(name) = model.filter(|_| parts.iter().all(|part| part.role != Role::Model)) { parts.push(Part { role: Role::Model, name: name.into(), memory: 0, cpu: Some(0.0) }) }
    parts
}

fn measure(processes: &[Process], model: Option<&str>) -> Vec<(Role, String, Spent)> {
    let ours = roles::share_out(processes, std::process::id(), &roles::noted());
    let of_model = model.into_iter().flat_map(|model| roles::ollama_programs(processes).into_iter().map(move |process| (process, Role::Model, model.to_string())));
    ours.into_iter().chain(of_model).filter_map(|(process, role, name)| Some((role, name, processes::spent_by(process)?))).collect()
}

fn read(before: &mut Option<Before>) -> Reading {
    let model = ollama::loaded();
    let spent = measure(&processes::running(), model.as_ref().map(|model| model.name.as_str()));
    let (now, cores) = (Instant::now(), std::thread::available_parallelism().map_or(1, |cores| cores.get() as u32));
    let last = before.as_ref().map(|before| (&before.times, now - before.at)).filter(|(_, passed)| *passed < TOO_OLD);
    let parts = with_model(add_up(&spent, last, cores), model.as_ref().map(|model| model.name.as_str()));
    *before = Some(Before { at: now, times: spent.iter().map(|(_, _, one)| ((one.process, one.started), one.time)).collect() });
    let (total, used) = memory_of_computer();
    Reading { total, used, parts, card_memory: model.map_or(0, |model| model.card_memory) }
}

pub fn start(app: AppHandle) -> Footprint {
    let before = Mutex::new(None);
    Footprint(Mutex::new(polling::start(BETWEEN_READINGS, move || {
        let _ = app.emit("footprint", read(&mut before.lock().unwrap()));
    })))
}

/// True reads now and keeps reading; false stops.
#[tauri::command]
pub fn footprint_watch(footprint: State<Footprint>, wanted: bool) {
    let _ = footprint.0.lock().unwrap().send(wanted);
}

/// What the island keeps on the disk, with the models of voice. Asked once each time the page opens.
#[tauri::command(async)]
pub fn footprint_disk(app: AppHandle) -> u64 {
    let program = std::env::current_exe().and_then(|file| file.metadata()).map_or(0, |file| file.len());
    program + app.path().app_local_data_dir().map_or(0, |folder| disk::size_of_folder(&folder))
}

/// The model of this computer leaves the memory now, instead of some minutes after its last use.
#[tauri::command(async)]
pub fn footprint_free_model() -> bool {
    ollama::unload()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spent(process: u32, memory: u64, time: u64) -> Spent { Spent { process, started: 1, memory, time } }

    #[test]
    fn programs_of_one_part_add_up_and_the_processor_is_of_the_whole_computer() {
        let seen = [(Role::Screen, String::new(), spent(1, 10, 15_000_000)), (Role::Screen, String::new(), spent(2, 20, 5_000_000)), (Role::Island, String::new(), spent(3, 5, 0))];
        let before: Times = [((1, 1), 5_000_000), ((3, 1), 0)].into();
        let parts = add_up(&seen, Some((&before, Duration::from_secs(2))), 4);
        let screen = parts.iter().find(|part| part.role == Role::Screen).unwrap();
        // One second of work in two, on one of four cores. The program that just came in does not count as a sudden effort.
        assert_eq!((screen.memory, screen.cpu), (30, Some(12.5)));
        assert_eq!(parts.len(), 2);
    }

    #[test]
    fn the_first_reading_does_not_know_the_processor() {
        assert_eq!(add_up(&[(Role::Island, String::new(), spent(1, 7, 9))], None, 4), [Part { role: Role::Island, name: String::new(), memory: 7, cpu: None }]);
    }

    #[test]
    fn a_model_without_a_program_here_still_shows_once() {
        let part = |memory| Part { role: Role::Model, name: "m".into(), memory, cpu: Some(0.0) };
        assert_eq!(with_model(vec![], Some("m")), [part(0)]);
        assert_eq!(with_model(vec![part(5)], Some("m")), [part(5)]);
        assert!(with_model(vec![], None).is_empty());
    }

    #[test]
    fn a_program_started_here_is_measured_with_its_part() {
        use std::os::windows::process::CommandExt;
        let mut child = std::process::Command::new("ping").args(["-n", "30", "127.0.0.1"]).stdout(std::process::Stdio::null()).creation_flags(0x0800_0000).spawn().unwrap();
        roles::note(child.id(), Role::Hearing, "");
        let measured = measure(&processes::running(), None);
        let (_, _, heard) = measured.iter().find(|(role, _, one)| *role == Role::Hearing && one.process == child.id()).unwrap();
        assert!(heard.memory > 0);
        assert!(measured.iter().any(|(role, _, one)| *role == Role::Island && one.process == std::process::id()));
        child.kill().unwrap();
        child.wait().unwrap();
    }

    /// `cargo test footprint_costs -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn footprint_costs() {
        let (mut before, started) = (None, Instant::now());
        for _ in 0..20 { read(&mut before); }
        println!("{:?} each: {:?}", started.elapsed() / 20, read(&mut before));
    }
}
