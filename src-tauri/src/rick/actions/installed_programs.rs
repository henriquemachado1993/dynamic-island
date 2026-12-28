//! Every program and game Rick may open: what the Start menu lists, what the stores of games have installed and what the
//! user keeps on the Desktop. Nothing here comes from an AI: it only says a name, and this is where names are looked for.

use super::desktop_links;
use super::plain_words::{plain, words};
use super::store_games;
use windows::core::{Interface, PWSTR};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, COINIT_MULTITHREADED};
use windows::Win32::UI::Shell::{BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, SHGetKnownFolderItem, KF_FLAG_DEFAULT, SIGDN, SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING};

/// They change what is installed, so opening them is left to the user.
const CHANGES_PROGRAMS: &[&str] = &["uninstall", "uninstaller", "desinstalar", "desinstalador", "setup", "installer", "instalador", "remove", "remover"];

/// `address` is what Windows opens: a place in the Start menu, a link of a store or a shortcut of the Desktop.
#[derive(Clone, Debug)]
pub struct Program { pub name: String, pub address: String }

fn read(text: windows::core::Result<PWSTR>) -> Option<String> {
    let text = text.ok()?;
    let read = unsafe { text.to_string() }.ok();
    unsafe { CoTaskMemFree(Some(text.as_ptr() as _)) };
    read
}
fn in_the_start_menu() -> windows::core::Result<Vec<Program>> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let menu: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
        let items: IEnumShellItems = menu.BindToHandler(None, &BHID_EnumItems)?;
        let (mut programs, mut next) = (vec![], [None]);
        while items.Next(&mut next, None).is_ok() {
            let Some(item) = next[0].take() else { break };
            let say = |how: SIGDN| read(item.cast::<IShellItem>().and_then(|item| item.GetDisplayName(how)));
            if let (Some(name), Some(id)) = (say(SIGDN_NORMALDISPLAY), say(SIGDN_PARENTRELATIVEPARSING)) { programs.extend(from_the_menu(name, id)) }
        }
        Ok(programs)
    }
}
/// The menu also has links to the pages of the programs. Those of games look the same, and are told by their store.
fn from_the_menu(name: String, id: String) -> Option<Program> {
    if store_games::is_game_link(&id) { return Some(Program { name, address: id }) }
    (!id.contains("://")).then(|| Program { name, address: format!(r"shell:AppsFolder\{id}") })
}

pub fn all() -> Vec<Program> {
    let everything = in_the_start_menu().unwrap_or_default().into_iter().chain(store_games::installed()).chain(desktop_links::on_the_desktop());
    without_repeats(everything.filter(|program| !words(&program.name).iter().any(|word| CHANGES_PROGRAMS.contains(&word.as_str()))))
}
/// The same game is in the menu and in its store, sometimes with another mark in the name.
fn without_repeats(programs: impl Iterator<Item = Program>) -> Vec<Program> {
    let mut seen = std::collections::HashSet::new();
    programs.filter(|program| { let (is_new_name, is_new_place) = (seen.insert(plain(&program.name)), seen.insert(program.address.to_lowercase())); is_new_name && is_new_place }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn games_of_the_menu_stay_and_pages_of_programs_go() {
        let address = |id: &str| from_the_menu("x".into(), id.into()).map(|program| program.address);
        assert_eq!(address("steam://rungameid/730").as_deref(), Some("steam://rungameid/730"));
        assert_eq!(address("com.squirrel.Discord.Discord").as_deref(), Some(r"shell:AppsFolder\com.squirrel.Discord.Discord"));
        for page in ["https://nodejs.org/", "http://support.steampowered.com/", "steam://uninstall/730"] { assert_eq!(address(page), None, "{page}") }
    }

    #[test]
    fn what_is_in_two_places_counts_once() {
        let program = |name: &str, address: &str| Program { name: name.into(), address: address.into() };
        let left = without_repeats([program("Backrooms Escape Together", "steam://rungameid/2"), program("Backrooms: Escape Together", "steam://rungameid/2"), program("Discord", "a"), program("Discord", "C:/b.lnk")].into_iter());
        assert_eq!(left.iter().map(|program| program.address.as_str()).collect::<Vec<_>>(), ["steam://rungameid/2", "a"]);
    }

    #[test]
    fn the_programs_of_this_computer_are_read_without_what_uninstalls() {
        let programs = all();
        assert!(programs.len() > 5, "{programs:?}");
        assert!(!programs.iter().any(|program| program.name.to_lowercase().starts_with("uninstall")));
    }
}
