//! The games Steam and Epic have installed, read from the files each store keeps, because not every game goes to the Start
//! menu. They open by the link of the store itself.

use super::installed_programs::Program;
use serde_json::Value;
use std::path::{Path, PathBuf};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

/// Only the links that start a game: the same stores have others that buy, install and uninstall.
const STARTS_A_GAME: &[&str] = &["steam://rungameid/", "com.epicgames.launcher://apps/", "uplay://launch/", "origin2://game/launch", "link2ea://launchgame/"];
/// What Steam installs beside the games.
const NOT_GAMES: &[&str] = &["steamworks common", "steam linux runtime", "proton "];
const FULLY_INSTALLED: u32 = 4;

pub fn is_game_link(address: &str) -> bool {
    let is_plain = address.bytes().all(|byte| byte.is_ascii_alphanumeric() || b":/.%?=&_-".contains(&byte));
    let does_more = ["uninstall", "action=install", "action=verify", "action=repair"].iter().any(|other| address.to_lowercase().contains(other));
    is_plain && !does_more && STARTS_A_GAME.iter().any(|start| address.strip_prefix(start).is_some_and(|game| !game.is_empty()))
}

pub fn installed() -> Vec<Program> {
    of_steam().into_iter().chain(of_epic()).collect()
}

/// The value of `"name"  "Counter-Strike 2"`, as Steam writes its files.
fn values_of<'a>(text: &'a str, field: &'a str) -> impl Iterator<Item = String> + 'a {
    text.lines().filter_map(move |line| {
        let mut parts = line.trim().splitn(3, '"').skip(1);
        if !parts.next()?.eq_ignore_ascii_case(field) { return None }
        let value = parts.next()?.trim().strip_prefix('"')?.strip_suffix('"')?;
        Some(value.replace("\\\\", "\\").replace("\\\"", "\""))
    })
}
fn steam_game(about: &str) -> Option<Program> {
    let of = |field| values_of(about, field).next();
    let (id, name, state) = (of("appid")?, of("name")?, of("StateFlags")?.parse::<u32>().ok()?);
    let is_game = !NOT_GAMES.iter().any(|other| name.to_lowercase().starts_with(other)) && id.bytes().all(|byte| byte.is_ascii_digit());
    (is_game && state & FULLY_INSTALLED != 0).then(|| Program { name, address: format!("steam://rungameid/{id}") })
}
fn files_in(folder: &Path, start: &str, end: &str) -> Vec<String> {
    let is_wanted = |path: &PathBuf| path.file_name().is_some_and(|name| { let name = name.to_string_lossy().to_lowercase(); name.starts_with(start) && name.ends_with(end) });
    std::fs::read_dir(folder).into_iter().flatten().flatten().map(|file| file.path()).filter(is_wanted).filter_map(|path| std::fs::read_to_string(path).ok()).collect()
}
fn of_steam() -> Vec<Program> {
    let Some(steam) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Valve\Steam").ok().and_then(|key| key.get_value::<String, _>("SteamPath").ok()) else { return vec![] };
    let own = PathBuf::from(steam).join("steamapps");
    // Each disk with games has a library of its own.
    let libraries = std::fs::read_to_string(own.join("libraryfolders.vdf")).unwrap_or_default();
    let mut folders: Vec<_> = values_of(&libraries, "path").map(|library| PathBuf::from(library).join("steamapps")).collect();
    if folders.is_empty() { folders.push(own) }
    folders.iter().flat_map(|folder| files_in(folder, "appmanifest_", ".acf")).filter_map(|about| steam_game(&about)).collect()
}

fn epic_game(about: &str) -> Option<Program> {
    let about: Value = serde_json::from_str(about).ok()?;
    let of = |field: &str| about[field].as_str().filter(|text| !text.is_empty());
    if about["bIsIncompleteInstall"].as_bool() == Some(true) || about["bIsApplication"].as_bool() == Some(false) { return None }
    let address = format!("com.epicgames.launcher://apps/{}%3A{}%3A{}?action=launch&silent=true", of("CatalogNamespace")?, of("CatalogItemId")?, of("AppName")?);
    is_game_link(&address).then(|| Program { name: of("DisplayName").unwrap_or_default().to_string(), address }).filter(|program| !program.name.is_empty())
}
fn of_epic() -> Vec<Program> {
    let kept = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\WOW6432Node\Epic Games\EpicGamesLauncher").ok().and_then(|key| key.get_value::<String, _>("AppDataPath").ok()).map(PathBuf::from);
    let usual = || PathBuf::from(std::env::var_os("ProgramData").unwrap_or_default()).join(r"Epic\EpicGamesLauncher\Data");
    files_in(&kept.unwrap_or_else(usual).join("Manifests"), "", ".item").iter().filter_map(|about| epic_game(about)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const MANIFEST: &str = "\"AppState\"\n{\n\t\"appid\"\t\t\"730\"\n\t\"name\"\t\t\"Counter-Strike 2\"\n\t\"StateFlags\"\t\t\"4\"\n}";

    #[test]
    fn a_game_of_steam_opens_by_its_number() {
        let game = steam_game(MANIFEST).unwrap();
        assert_eq!((game.name.as_str(), game.address.as_str()), ("Counter-Strike 2", "steam://rungameid/730"));
        assert!(steam_game(&MANIFEST.replace("\"4\"", "\"1026\"")).is_none(), "still downloading");
        assert!(steam_game(&MANIFEST.replace("Counter-Strike 2", "Steamworks Common Redistributables")).is_none());
        assert!(steam_game(&MANIFEST.replace("730", "730&x")).is_none());
    }

    #[test]
    fn the_libraries_of_every_disk_are_read() {
        let libraries = "\"libraryfolders\"\n{\n\"0\"\n{\n\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\"apps\" { }\n}\n\"1\"\n{\n\"path\"\t\t\"D:\\\\SteamLibrary\"\n}\n}";
        assert_eq!(values_of(libraries, "path").collect::<Vec<_>>(), [r"C:\Program Files (x86)\Steam", r"D:\SteamLibrary"]);
    }

    #[test]
    fn a_game_of_epic_opens_by_the_link_of_its_store() {
        let about = r#"{"bIsApplication":true,"bIsIncompleteInstall":false,"DisplayName":"Red Dead Redemption 2","AppName":"Heather","CatalogNamespace":"b30b","CatalogItemId":"22a7"}"#;
        assert_eq!(epic_game(about).unwrap().address, "com.epicgames.launcher://apps/b30b%3A22a7%3AHeather?action=launch&silent=true");
        assert!(epic_game(&about.replace("\"bIsIncompleteInstall\":false", "\"bIsIncompleteInstall\":true")).is_none());
    }

    #[test]
    fn only_links_that_start_a_game_count() {
        for good in ["steam://rungameid/730", "com.epicgames.launcher://apps/a:b:c?action=launch", "uplay://launch/1/0"] { assert!(is_game_link(good), "{good}") }
        for wrong in ["steam://uninstall/730", "steam://run/730//-exec evil", "steam://rungameid/", "https://a.com", "com.epicgames.launcher://apps/a?action=uninstall", "steam://rungameid/7\" x", "ms-settings:privacy"] { assert!(!is_game_link(wrong), "{wrong}") }
    }
}
