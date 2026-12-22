//! The program behind a port: whether it is one of the user's, what it is and where it was started.

use std::path::Path;
use windows::core::{Owned, PWSTR};
use windows::Wdk::System::Threading::{NtQueryInformationProcess, ProcessBasicInformation};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::Diagnostics::Debug::ReadProcessMemory;
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_ACCESS_RIGHTS, PROCESS_BASIC_INFORMATION, PROCESS_NAME_WIN32, PROCESS_QUERY_INFORMATION,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE, PROCESS_VM_READ,
};

/// They run what the user writes, wherever they are installed.
const RUNTIMES: [&str; 12] = ["node", "bun", "deno", "java", "javaw", "ruby", "php", "dotnet", "nginx", "httpd", "caddy", "iisexpress"];
const DATABASES: [&str; 7] = ["postgres", "mysqld", "mariadbd", "redis-server", "mongod", "memurai", "sqlservr"];
/// Where programs are installed in any drive, games included.
const INSTALLED_ANYWHERE: [&str; 3] = ["\\program files", "\\steamapps\\", "\\xboxgames\\"];
/// They hold the ports of everything inside them: ending one would end it all.
const CONTAINERS: [&str; 3] = ["com.docker.backend", "wslrelay", "wslhost"];

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Owner {
    name: String,
    /// "site", "database" or "container".
    kind: &'static str,
    /// The folder it was started in, which is usually the project's name.
    project: String,
    pub can_stop: bool,
}

/// None for everything that is not the user's own work: Windows, and programs that merely talk to themselves.
fn kind_of(name: &str, file: &str, installed_in: &[String]) -> Option<&'static str> {
    let is = |list: &[&str]| list.contains(&name);
    let file = file.to_lowercase();
    let is_installed = || installed_in.iter().any(|folder| file.starts_with(folder.as_str())) || INSTALLED_ANYWHERE.iter().any(|piece| file.contains(piece));
    match () {
        _ if is(&DATABASES) => Some("database"),
        _ if is(&CONTAINERS) => Some("container"),
        _ if is(&RUNTIMES) || name.starts_with("python") || !is_installed() => Some("site"),
        _ => None,
    }
}

fn installed_folders() -> Vec<String> {
    let folder = |name: &str| std::env::var(name).ok().map(|path| path.to_lowercase() + "\\");
    let mut folders: Vec<String> = ["ProgramFiles", "ProgramFiles(x86)", "ProgramData", "WINDIR", "LOCALAPPDATA", "APPDATA"].iter().filter_map(|name| folder(name)).collect();
    folders.retain(|path| path.len() > 3);
    folders
}

fn open(process: u32, rights: PROCESS_ACCESS_RIGHTS) -> Option<Owned<HANDLE>> {
    unsafe { OpenProcess(rights, false, process).ok().map(|handle| Owned::new(handle)) }
}

fn file_of(process: u32) -> Option<String> {
    let handle = open(process, PROCESS_QUERY_LIMITED_INFORMATION)?;
    let (mut path, mut size) = ([0u16; 1024], 1024);
    unsafe { QueryFullProcessImageNameW(*handle, PROCESS_NAME_WIN32, PWSTR(path.as_mut_ptr()), &mut size) }.ok()?;
    Some(String::from_utf16_lossy(&path[..size as usize]))
}

fn read_memory<T: Copy>(process: HANDLE, address: usize) -> Option<T> {
    let mut value = std::mem::MaybeUninit::<T>::zeroed();
    unsafe {
        ReadProcessMemory(process, address as _, value.as_mut_ptr() as _, std::mem::size_of::<T>(), None).ok()?;
        Some(value.assume_init())
    }
}

/// Windows has no function for this: it is where every 64 bit program keeps it. Not found, the port shows without it.
fn started_in(process: u32) -> Option<String> {
    const PARAMETERS: usize = 0x20;
    const CURRENT_FOLDER: usize = 0x38;
    let handle = open(process, PROCESS_QUERY_INFORMATION | PROCESS_VM_READ)?;
    let mut about = PROCESS_BASIC_INFORMATION::default();
    let asked = unsafe { NtQueryInformationProcess(*handle, ProcessBasicInformation, &mut about as *mut _ as _, std::mem::size_of_val(&about) as u32, std::ptr::null_mut()) };
    asked.ok().ok()?;
    let parameters = read_memory::<usize>(*handle, about.PebBaseAddress as usize + PARAMETERS)?;
    let length = read_memory::<u16>(*handle, parameters + CURRENT_FOLDER)? as usize / 2;
    let address = read_memory::<usize>(*handle, parameters + CURRENT_FOLDER + 8)?;
    let mut folder = vec![0u16; length.min(1024)];
    unsafe { ReadProcessMemory(*handle, address as _, folder.as_mut_ptr() as _, folder.len() * 2, None).ok()? };
    Some(String::from_utf16_lossy(&folder))
}

fn last_part(path: &str) -> String {
    Path::new(path.trim_end_matches('\\')).file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Services do not let their file be asked for, and none of those is the user's to end.
pub fn describe(process: u32) -> Option<Owner> {
    let file = file_of(process)?;
    let name = Path::new(&file).file_stem()?.to_string_lossy().into_owned();
    let kind = kind_of(&name.to_lowercase(), &file, &installed_folders())?;
    let project = if kind == "site" { started_in(process).map(|folder| last_part(&folder)).unwrap_or_default() } else { String::new() };
    Some(Owner { can_stop: kind != "container" && open(process, PROCESS_TERMINATE).is_some(), name, kind, project })
}

pub fn stop(process: u32) -> bool {
    open(process, PROCESS_TERMINATE).is_some_and(|handle| unsafe { TerminateProcess(*handle, 1) }.is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_the_user_runs_is_listed() {
        let installed = ["c:\\program files\\".to_string(), "c:\\users\\ana\\appdata\\local\\".to_string(), "c:\\windows\\".to_string()];
        let kind = |name: &str, file: &str| kind_of(name, file, &installed);
        assert_eq!(kind("node", r"C:\Program Files\nodejs\node.exe"), Some("site"));
        assert_eq!(kind("shop", r"D:\work\shop\target\debug\shop.exe"), Some("site"));
        assert_eq!(kind("postgres", r"C:\Program Files\PostgreSQL\17\bin\postgres.exe"), Some("database"));
        assert_eq!(kind("com.docker.backend", r"C:\Program Files\Docker\com.docker.backend.exe"), Some("container"));
        assert_eq!(kind("discord", r"C:\Users\ana\AppData\Local\Discord\Discord.exe"), None);
        assert_eq!(kind("python3.12", r"C:\Users\ana\AppData\Local\uv\python3.12.exe"), Some("site"));
        assert_eq!(kind("game", r"D:\SteamLibrary\steamapps\common\Game\game.exe"), None);
        assert_eq!(kind("svchost", r"C:\Windows\System32\svchost.exe"), None);
    }

    #[test]
    fn a_program_tells_the_folder_it_was_started_in() {
        let here = std::env::current_dir().unwrap();
        assert_eq!(last_part(&started_in(std::process::id()).unwrap()), last_part(&here.to_string_lossy()));
    }

    #[test]
    fn windows_itself_cannot_be_ended() {
        assert!(!stop(4));
    }
}
