//! What the computer of the user is made of, so "does my PC run this game?" has an answer. Only told when the user turned
//! it on, and what the settings show is what is told. Never the names of the computer and of the user, serial numbers,
//! the network, or names of files and folders.

use crate::footprint::memory_of_computer;
use crate::gpu::main_name_and_memory;
use crate::hardware::drives::inside;
use serde_json::{json, Value};
use std::collections::HashSet;
use windows::core::PCWSTR;
use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, EnumDisplaySettingsW, DEVMODEW, DISPLAY_DEVICEW, DISPLAY_DEVICE_ATTACHED_TO_DESKTOP, ENUM_CURRENT_SETTINGS};
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_REMOTESESSION};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

const GB: f64 = 1_073_741_824.0;
/// The first build of Windows 11, which still calls itself 10 in the registry.
const FIRST_OF_11: u32 = 22000;
const BROWSERS: &[(&str, &str)] = &[("chromehtml", "Chrome"), ("msedge", "Edge"), ("firefox", "Firefox"), ("brave", "Brave"), ("opera", "Opera"), ("vivaldi", "Vivaldi"), ("arc", "Arc")];

/// The name the page translates, and the value as it is told.
pub type Fact = (&'static str, String);

fn registry(root: &RegKey, path: &str, name: &str) -> String { root.open_subkey(path).and_then(|key| key.get_value(name)).unwrap_or_default() }
fn windows_named(product: &str, version: &str, build: u32) -> String {
    let product = if build >= FIRST_OF_11 { product.replace("Windows 10", "Windows 11") } else { product.into() };
    format!("{product} {version}").trim().into()
}
fn windows() -> String {
    let (machine, path) = (RegKey::predef(HKEY_LOCAL_MACHINE), r"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
    windows_named(&registry(&machine, path, "ProductName"), &registry(&machine, path, "DisplayVersion"), registry(&machine, path, "CurrentBuildNumber").parse().unwrap_or(0))
}
fn processor() -> String { registry(&RegKey::predef(HKEY_LOCAL_MACHINE), r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString").split_whitespace().collect::<Vec<_>>().join(" ") }
fn in_gb(bytes: u64) -> u64 { (bytes as f64 / GB).round() as u64 }
fn graphics() -> String { main_name_and_memory().map_or(String::new(), |(name, memory)| if in_gb(memory) == 0 { name } else { format!("{name}, {} GB", in_gb(memory)) }) }

/// Free and total, in signs that need no translation. The exact figure changes all day and says more than is needed.
fn space(letter: &str, free: u64, total: u64) -> String {
    let free = in_gb(free);
    let free = if free < 10 { "< 10".into() } else { format!("~{}", free / 10 * 10) };
    format!("{letter} {free} GB / {} GB", in_gb(total))
}
fn drives() -> String { inside().iter().map(|(letter, free, total)| space(letter, *free, *total)).collect::<Vec<_>>().join("; ") }

fn screens() -> String {
    // From far away, Windows tells the screen of the other computer.
    if unsafe { GetSystemMetrics(SM_REMOTESESSION) } != 0 { return String::new() }
    let mut found = vec![];
    for number in 0.. {
        let mut screen = DISPLAY_DEVICEW { cb: size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
        if !unsafe { EnumDisplayDevicesW(PCWSTR::null(), number, &mut screen, 0) }.as_bool() { break }
        let mut mode = DEVMODEW { dmSize: size_of::<DEVMODEW>() as u16, ..Default::default() };
        let is_on = screen.StateFlags.contains(DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) && unsafe { EnumDisplaySettingsW(PCWSTR(screen.DeviceName.as_ptr()), ENUM_CURRENT_SETTINGS, &mut mode) }.as_bool();
        if is_on { found.push(format!("{}x{}, {} Hz", mode.dmPelsWidth, mode.dmPelsHeight, mode.dmDisplayFrequency)) }
    }
    found.join("; ")
}
fn browser_named(id: &str) -> &'static str { let id = id.to_lowercase(); BROWSERS.iter().find(|(start, _)| id.starts_with(start)).map_or("", |(_, name)| name) }
fn browser() -> String { browser_named(&registry(&RegKey::predef(HKEY_CURRENT_USER), r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice", "ProgId")).into() }

/// `programs`: those he already opened for the user.
pub fn facts(programs: &[String]) -> Vec<Fact> {
    let memory = format!("{} GB", in_gb(memory_of_computer().0));
    let all = [("windows", windows()), ("processor", processor()), ("graphics", graphics()), ("memory", memory), ("drives", drives()), ("screens", screens()), ("browser", browser()), ("programs", programs.join(", "))];
    all.into_iter().filter(|(_, value)| !value.is_empty()).collect()
}
pub fn told(facts: &[Fact]) -> String {
    let all: Value = facts.iter().map(|(name, value)| (if *name == "drives" { "drives, as free space / size" } else { name }.to_string(), json!(value))).collect::<serde_json::Map<_, _>>().into();
    format!("The computer of the user, to use when the request is about it: {all}\n")
}

/// The names in what was done, the most opened first.
pub fn opened_programs(done: impl Iterator<Item = String>) -> Vec<String> {
    const MOST: usize = 10;
    let names: Vec<String> = done.filter_map(|done| serde_json::from_str::<Value>(done.strip_prefix("program.open ")?).ok()?["name"].as_str().map(String::from)).collect();
    let mut seen = HashSet::new();
    let mut each: Vec<_> = names.iter().filter(|name| seen.insert(name.to_lowercase())).cloned().collect();
    each.sort_by_key(|name| std::cmp::Reverse(names.iter().filter(|other| other.to_lowercase() == name.to_lowercase()).count()));
    each.truncate(MOST);
    each
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_computer_is_read_without_saying_whose_it_is() {
        let all = facts(&["Spotify".into()]);
        let names: Vec<_> = all.iter().map(|(name, _)| *name).collect();
        for name in ["windows", "processor", "memory", "drives", "programs"] { assert!(names.contains(&name), "{name}: {all:?}") }
        let told = told(&all).to_lowercase();
        for private in ["COMPUTERNAME", "USERNAME"] { let private = std::env::var(private).unwrap_or_default().to_lowercase(); assert!(private.len() < 4 || !told.contains(&private), "{private}") }
        println!("{told}");
    }

    #[test]
    fn windows_11_is_called_by_its_name() {
        assert_eq!([windows_named("Windows 10 Pro", "24H2", 26100), windows_named("Windows 10 Home", "22H2", 19045)], ["Windows 11 Pro 24H2", "Windows 10 Home 22H2"]);
    }

    #[test]
    fn the_free_space_is_rounded() {
        let gb = GB as u64;
        assert_eq!([space("C:", 347 * gb, 931 * gb), space("D:", 4 * gb, 100 * gb)], ["C: ~340 GB / 931 GB", "D: < 10 GB / 100 GB"]);
    }

    #[test]
    fn an_unknown_browser_is_not_told() {
        assert_eq!(["ChromeHTML", "FirefoxURL-308046B0AF4A39CB", "MSEdgeHTM", "SomethingElse"].map(browser_named), ["Chrome", "Firefox", "Edge", ""]);
    }

    #[test]
    fn programs_come_by_how_much_they_are_opened() {
        let done = [r#"program.open {"name":"Steam"}"#, r#"program.open {"name":"Spotify"}"#, "program.open", r#"file.open {"path":"Desktop/secret.pdf"}"#, r#"program.open {"name":"spotify"}"#];
        assert_eq!(opened_programs(done.map(String::from).into_iter()), ["Spotify", "Steam"]);
    }
}
