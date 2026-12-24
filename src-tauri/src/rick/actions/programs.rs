//! The installed programs, as the Start menu lists them. Only those can be opened, by name and without any argument.

use super::places::Places;
use super::plain_words::{closeness, words};
use super::{text, Done, Prepared};
use serde_json::{json, Value};
use windows::core::{Interface, PWSTR};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, COINIT_MULTITHREADED};
use windows::Win32::UI::Shell::{BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, SHGetKnownFolderItem, KF_FLAG_DEFAULT, SIGDN, SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING};

/// They change what is installed, so opening them is left to the user.
const CHANGES_PROGRAMS: &[&str] = &["uninstall", "uninstaller", "desinstalar", "desinstalador", "setup", "installer", "instalador", "remove", "remover"];
const MOST_NAMED: usize = 6;

#[derive(Clone, Debug)]
struct Program { name: String, id: String }

fn read(text: windows::core::Result<PWSTR>) -> Option<String> {
    let text = text.ok()?;
    let read = unsafe { text.to_string() }.ok();
    unsafe { CoTaskMemFree(Some(text.as_ptr() as _)) };
    read
}
fn installed() -> Vec<Program> {
    let list = || -> windows::core::Result<Vec<Program>> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let menu: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
            let items: IEnumShellItems = menu.BindToHandler(None, &BHID_EnumItems)?;
            let (mut programs, mut next) = (vec![], [None]);
            while items.Next(&mut next, None).is_ok() {
                let Some(item) = next[0].take() else { break };
                let say = |how: SIGDN| read(item.cast::<IShellItem>().and_then(|item| item.GetDisplayName(how)));
                if let (Some(name), Some(id)) = (say(SIGDN_NORMALDISPLAY), say(SIGDN_PARENTRELATIVEPARSING)) { programs.push(Program { name, id }) }
            }
            Ok(programs)
        }
    };
    let mut programs = list().unwrap_or_default();
    // The menu also has links to the pages of the programs.
    programs.retain(|program| !program.id.contains("://") && !words(&program.name).iter().any(|word| CHANGES_PROGRAMS.contains(&word.as_str())));
    programs
}

/// The one with the name asked for. When there is a doubt the names go back to the AI, which asks the user.
pub fn closest<'a, T>(all: &'a [T], asked: &str, name_of: impl Fn(&T) -> &str) -> Result<&'a T, String> {
    let mut near: Vec<_> = all.iter().filter_map(|one| Some((closeness(name_of(one), asked)?, one))).collect();
    near.sort_by_key(|(closeness, one)| (*closeness, name_of(one).len()));
    let named = |some: Vec<&T>| some.into_iter().take(MOST_NAMED).map(|one| name_of(one).to_string()).collect::<Vec<_>>().join(", ");
    match near.as_slice() {
        [] => {
            let shares = |one: &&T| words(name_of(one)).iter().any(|word| words(asked).contains(word));
            let alike = named(all.iter().filter(shares).collect());
            Err(if alike.is_empty() { format!("nothing here is called '{asked}'") } else { format!("nothing here is called '{asked}'. There is: {alike}") })
        }
        [(_, one)] => Ok(one),
        [(first, one), (second, _), ..] if first < second => Ok(one),
        [(first, _), ..] => Err(format!("more than one has that name: {}. Ask the user which one", named(near.iter().filter(|(closeness, _)| closeness == first).map(|(_, one)| *one).collect()))),
    }
}

pub fn open(input: &Value, _: Places) -> Result<Prepared, String> {
    let program = closest(&installed(), text(input, "name"), |program| &program.name)?.clone();
    Ok(Prepared::new(json!({ "name": program.name }), move |_| {
        crate::shell::open_site(&format!(r"shell:AppsFolder\{}", program.id));
        Ok(Done::telling(json!({ "opened": program.name })))
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_closest_name_wins_and_a_doubt_is_asked() {
        let all = ["Word", "WordPad", "Google Chrome", "Visual Studio Code", "Visual Studio 2022"].map(String::from);
        let find = |asked: &str| closest(&all, asked, |name| name).cloned();
        assert_eq!(find("word").unwrap(), "Word");
        assert_eq!(find("chrome").unwrap(), "Google Chrome");
        assert!(find("visual studio").unwrap_err().contains("more than one"));
        assert!(find("VS Code").unwrap_err().contains("Visual Studio Code"));
        assert!(find("photoshop").unwrap_err().ends_with("'photoshop'"));
    }

    #[test]
    fn the_start_menu_is_read_without_what_uninstalls() {
        let programs = installed();
        assert!(programs.len() > 5, "{programs:?}");
        assert!(!programs.iter().any(|program| program.name.to_lowercase().starts_with("uninstall")));
        assert!(open(&json!({ "name": "cmd /c del" }), Places::here().unwrap()).is_err());
    }
}
