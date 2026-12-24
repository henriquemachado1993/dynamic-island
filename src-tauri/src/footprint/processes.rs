//! The programs running now, and what each of them takes.

use windows::core::Owned;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS_EX, PROCESS_MEMORY_COUNTERS_EX2};
use windows::Win32::System::Threading::{GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::Foundation::HANDLE;

#[derive(Clone, Debug)]
pub struct Process { pub id: u32, pub parent: u32, pub name: String }

/// `time` is of the processor. Both times are in tenths of a microsecond.
#[derive(Clone, Copy, Debug)]
pub struct Spent { pub process: u32, pub started: u64, pub memory: u64, pub time: u64 }

pub fn running() -> Vec<Process> {
    let mut found = vec![];
    unsafe {
        let Ok(all) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).map(|handle| Owned::new(handle)) else { return found };
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(*all, &mut entry).is_ok();
        while more {
            let length = entry.szExeFile.iter().position(|&letter| letter == 0).unwrap_or(0);
            found.push(Process { id: entry.th32ProcessID, parent: entry.th32ParentProcessID, name: String::from_utf16_lossy(&entry.szExeFile[..length]).to_lowercase() });
            more = Process32NextW(*all, &mut entry).is_ok();
        }
    }
    found
}

/// Only what belongs to that program alone, as the Task Manager shows it. The whole working set counts again, in each
/// program, what they share: the island's own would look four times bigger.
fn own_memory(process: HANDLE) -> Option<u64> {
    let (mut new, mut old) = (PROCESS_MEMORY_COUNTERS_EX2::default(), PROCESS_MEMORY_COUNTERS_EX::default());
    unsafe {
        if K32GetProcessMemoryInfo(process, (&raw mut new).cast(), size_of_val(&new) as u32).as_bool() { return Some(new.PrivateWorkingSetSize as u64) }
        // Windows 10 before 22H2 has only the memory asked for, a little more than what is in use.
        K32GetProcessMemoryInfo(process, (&raw mut old).cast(), size_of_val(&old) as u32).as_bool().then_some(old.PrivateUsage as u64)
    }
}

fn whole(time: FILETIME) -> u64 { u64::from(time.dwHighDateTime) << 32 | u64::from(time.dwLowDateTime) }

/// None when it just ended.
pub fn spent_by(process: u32) -> Option<Spent> {
    let [mut started, mut ended, mut kernel, mut user] = [FILETIME::default(); 4];
    unsafe {
        let handle = Owned::new(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process).ok()?);
        GetProcessTimes(*handle, &mut started, &mut ended, &mut kernel, &mut user).ok()?;
        Some(Spent { process, started: whole(started), memory: own_memory(*handle)?, time: whole(kernel) + whole(user) })
    }
}
