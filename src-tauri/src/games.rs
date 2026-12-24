//! Which game is running. A program counts as one when it lives in a game store's folder or in the list Windows keeps
//! for its own Game Bar. Nothing is ever read from the game itself, so anti-cheat programs have nothing to object to.

use crate::mixer::friendly;
use std::path::Path;
use tauri::{AppHandle, Emitter};
use windows::core::{Owned, PWSTR};
use windows::Win32::Foundation::{HANDLE, WAIT_TIMEOUT};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, WaitForSingleObject, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

/// The folder right after one of these has the game's name.
const LIBRARIES: [&str; 6] = ["\\steamapps\\common\\", "\\epic games\\", "\\xboxgames\\", "\\gog galaxy\\games\\", "\\ubisoft game launcher\\games\\", "\\ea games\\"];
/// What stores and Steam keep beside the games.
const NOT_GAMES: [&str; 7] = ["launcher", "wallpaper_engine", "steamworks shared", "steamvr", "directxredist", "soundpad", "easyanticheat"];
const GAME_BAR_LIST: &str = r"System\GameConfigStore\Children";

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Game { name: String, file: String }

/// The game's folder, in a store's library.
fn library_name(file: &str) -> Option<String> {
    let lower = file.to_lowercase();
    // A name with letters that change length in lower case would cut the text in the wrong place.
    if lower.len() != file.len() {
        return None;
    }
    let start = LIBRARIES.iter().find_map(|library| lower.find(library).map(|at| at + library.len()))?;
    let (name, _) = file.get(start..)?.split_once('\\')?;
    (!NOT_GAMES.iter().any(|other| name.to_lowercase().contains(other))).then(|| name.replace('_', " "))
}

fn is_in_game_bar(file: &str) -> bool {
    let Ok(list) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(GAME_BAR_LIST) else { return false };
    let path_of = |name: String| list.open_subkey(name).and_then(|game| game.get_value::<String, _>("MatchedExeFullPath"));
    list.enum_keys().flatten().any(|name| path_of(name).is_ok_and(|path| path.eq_ignore_ascii_case(file)))
}

fn recognize(file: String) -> Option<Game> {
    let exe = Path::new(&file).file_name()?.to_string_lossy().into_owned();
    let is_excluded = || NOT_GAMES.iter().any(|other| file.to_lowercase().contains(other)) || crate::media_source::is_browser(&exe);
    let name = library_name(&file).or_else(|| (!is_excluded() && is_in_game_bar(&file)).then(|| friendly(&exe)))?;
    Some(Game { name, file })
}

fn file_of(process: HANDLE) -> Option<String> {
    let (mut path, mut size) = ([0u16; 1024], 1024);
    unsafe { QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(path.as_mut_ptr()), &mut size) }.ok()?;
    Some(String::from_utf16_lossy(&path[..size as usize]))
}

/// The file of a running program, or None when Windows does not let it be asked for.
pub fn file_of_process(id: u32) -> Option<String> {
    let process = unsafe { Owned::new(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id).ok()?) };
    file_of(*process)
}

/// Follows one game from when it is first in front until it closes.
#[derive(Default)]
pub struct GameWatch { front: isize, playing: Option<Owned<HANDLE>> }

impl GameWatch {
    fn has_ended(&self) -> bool {
        self.playing.as_ref().is_some_and(|game| unsafe { WaitForSingleObject(**game, 0) } != WAIT_TIMEOUT)
    }

    pub fn is_playing(&self) -> bool {
        self.playing.is_some()
    }

    /// Called every second; it only does something when another window comes to the front.
    pub fn look(&mut self, app: &AppHandle) {
        if self.has_ended() {
            self.playing = None;
            let _ = app.emit("game", None::<Game>);
        }
        let front = unsafe { GetForegroundWindow() };
        if front.0 as isize == self.front || self.playing.is_some() {
            return;
        }
        self.front = front.0 as isize;
        let mut id = 0;
        unsafe { GetWindowThreadProcessId(front, Some(&mut id)) };
        let Ok(process) = (unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE, false, id) }) else { return };
        let process = unsafe { Owned::new(process) };
        if let Some(game) = file_of(*process).and_then(recognize) {
            self.playing = Some(process);
            let _ = app.emit("game", Some(game));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn games_get_the_name_of_their_folder() {
        let name = |file: &str| library_name(file);
        assert_eq!(name(r"D:\SteamLibrary\steamapps\common\ForzaHorizon5\ForzaHorizon5.exe").as_deref(), Some("ForzaHorizon5"));
        assert_eq!(name(r"D:\SteamLibrary\steamapps\common\Backrooms_Escape\BET\Binaries\Win64\BET-Win64-Shipping.exe").as_deref(), Some("Backrooms Escape"));
        assert_eq!(name(r"C:\Program Files\Epic Games\Fortnite\Fortnite.exe").as_deref(), Some("Fortnite"));
    }

    #[test]
    fn a_running_program_tells_its_file() {
        let this = unsafe { Owned::new(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE, false, std::process::id()).unwrap()) };
        assert_eq!(file_of(*this).unwrap().to_lowercase(), std::env::current_exe().unwrap().to_string_lossy().to_lowercase());
        assert_eq!(unsafe { WaitForSingleObject(*this, 0) }, WAIT_TIMEOUT);
    }

    #[test]
    fn stores_and_tools_are_not_games() {
        for file in [
            r"C:\Program Files\Epic Games\Launcher\Portal\EpicGamesLauncher.exe",
            r"C:\Steam\steamapps\common\wallpaper_engine\wallpaper64.exe",
            r"C:\Program Files (x86)\Steam\steam.exe",
            r"C:\Windows\notepad.exe",
            r"C:\Steam\steamapps\common\loose.exe",
        ] {
            assert_eq!(library_name(file), None, "{file}");
        }
    }
}
