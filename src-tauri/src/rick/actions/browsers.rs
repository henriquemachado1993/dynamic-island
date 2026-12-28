//! The browsers Windows knows, for who asks for one by name. Without a name, sites open in the default one.

use super::plain_words::words;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

const LIST: &str = r"SOFTWARE\Clients\StartMenuInternet";
/// The names as people say them, and what is in the name Windows has.
const KNOWN: &[(&str, &str)] = &[("chrome", "chrome"), ("edge", "edge"), ("firefox", "firefox"), ("brave", "brave"), ("opera", "opera"), ("operagx", "opera gx"), ("vivaldi", "vivaldi")];

pub struct Browser { pub name: String, pub file: String }

/// The program in `"C:\...\chrome.exe" --something`.
fn program_in(command: &str) -> Option<String> {
    let command = command.trim();
    let file = match command.strip_prefix('"') { Some(rest) => rest.split('"').next()?, None => command };
    file.to_lowercase().ends_with(".exe").then(|| file.to_string())
}
fn installed() -> Vec<Browser> {
    let in_one = |root| {
        let Ok(list) = RegKey::predef(root).open_subkey(LIST) else { return vec![] };
        list.enum_keys().flatten().filter_map(|key| {
            let browser = list.open_subkey(&key).ok()?;
            let command: String = browser.open_subkey(r"shell\open\command").ok()?.get_value("").ok()?;
            Some(Browser { name: browser.get_value("").unwrap_or(key), file: program_in(&command)? })
        }).collect::<Vec<_>>()
    };
    in_one(HKEY_LOCAL_MACHINE).into_iter().chain(in_one(HKEY_CURRENT_USER)).collect()
}
fn among(all: Vec<Browser>, asked: &str) -> Option<Browser> {
    let asked = words(asked).concat();
    let (_, inside) = KNOWN.iter().find(|(said, _)| *said == asked)?;
    let mut fits: Vec<_> = all.into_iter().filter(|browser| words(&browser.name).join(" ").contains(inside)).collect();
    // "Opera" before "Opera GX".
    fits.sort_by_key(|browser| browser.name.len());
    fits.into_iter().next()
}
pub fn called(asked: &str) -> Option<Browser> { among(installed(), asked).filter(|browser| std::path::Path::new(&browser.file).exists()) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_browser_is_found_by_the_name_people_say() {
        let all = || ["Opera GX Stable", "Opera Stable", "Google Chrome", "Microsoft Edge", "Internet Explorer"].map(|name| Browser { name: name.into(), file: "a.exe".into() }).into();
        let found = |asked: &str| among(all(), asked).map(|browser| browser.name);
        assert_eq!(["Chrome", "edge", "opera", "opera gx"].map(found), ["Google Chrome", "Microsoft Edge", "Opera Stable", "Opera GX Stable"].map(|name| Some(name.into())));
        assert_eq!(["firefox", "explorer", ""].map(found), [None, None, None]);
    }

    #[test]
    fn only_the_program_is_taken_from_the_command() {
        assert_eq!(program_in(r#""C:\Program Files\a\chrome.exe" --x "%1""#).as_deref(), Some(r"C:\Program Files\a\chrome.exe"));
        assert_eq!(program_in(r"C:\Program Files\b\iexplore.exe").as_deref(), Some(r"C:\Program Files\b\iexplore.exe"));
        assert_eq!(program_in("rundll32 x"), None);
    }
}
