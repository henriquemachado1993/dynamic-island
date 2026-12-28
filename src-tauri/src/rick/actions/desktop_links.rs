//! The shortcuts the user keeps on the Desktop. Some games and programs are nowhere else. A shortcut can start anything, so
//! only a plain one counts: a program that is not of Windows nor in Downloads, and with nothing written after it.

use super::installed_programs::Program;
use super::places::known;
use super::store_games::is_game_link;
use std::path::{Path, PathBuf};
use windows::core::{Interface, HSTRING};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, STGM_READ};
use windows::Win32::UI::Shell::{FOLDERID_Desktop, FOLDERID_Downloads, FOLDERID_Profile, FOLDERID_PublicDesktop, IShellLinkW, ShellLink, SLGP_RAWPATH};

const LONGEST: usize = 1024;

pub fn on_the_desktop() -> Vec<Program> {
    // With OneDrive there may be two of them.
    let mut folders: Vec<_> = [known(&FOLDERID_Desktop), known(&FOLDERID_Profile).map(|home| home.join("Desktop")), known(&FOLDERID_PublicDesktop)].into_iter().flatten().collect();
    folders.sort();
    folders.dedup();
    folders.iter().filter_map(|folder| std::fs::read_dir(folder).ok()).flatten().flatten().filter_map(|file| program_of(&file.path())).collect()
}
fn program_of(link: &Path) -> Option<Program> {
    let name = link.file_stem()?.to_string_lossy().into_owned();
    let address = match link.extension()?.to_string_lossy().to_lowercase().as_str() {
        "url" => address_in(&read_text(link)?).filter(|address| is_game_link(address))?,
        "lnk" => { let (target, more) = target_of(link)?; is_plain(&target, &more).then(|| link.to_string_lossy().into_owned())? }
        _ => return None,
    };
    Some(Program { name, address })
}

/// Epic writes these in two bytes for each letter.
fn read_text(file: &Path) -> Option<String> {
    let bytes = std::fs::read(file).ok()?;
    let Some(wide) = bytes.strip_prefix(&[0xff, 0xfe]) else { return Some(String::from_utf8_lossy(&bytes).into_owned()) };
    Some(String::from_utf16_lossy(&wide.chunks_exact(2).map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect::<Vec<_>>()))
}
fn address_in(text: &str) -> Option<String> {
    text.lines().find_map(|line| line.trim().strip_prefix("URL=")).map(|address| address.trim().to_string())
}

/// The program it starts, and what is written after it.
fn target_of(link: &Path) -> Option<(PathBuf, String)> {
    let until_the_end = |text: &[u16]| String::from_utf16_lossy(&text[..text.iter().position(|letter| *letter == 0).unwrap_or(text.len())]);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let shell: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
        shell.cast::<IPersistFile>().ok()?.Load(&HSTRING::from(link.as_os_str()), STGM_READ).ok()?;
        let (mut target, mut more) = ([0u16; LONGEST], [0u16; LONGEST]);
        shell.GetPath(&mut target, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32).ok()?;
        shell.GetArguments(&mut more).ok()?;
        Some((PathBuf::from(until_the_end(&target)), until_the_end(&more)))
    }
}
fn is_plain(target: &Path, more: &str) -> bool {
    let lower = |path: &Path| path.to_string_lossy().to_lowercase();
    let closed = [std::env::var_os("WINDIR").map(PathBuf::from), known(&FOLDERID_Downloads), Some(std::env::temp_dir())];
    let is_program = target.extension().is_some_and(|kind| kind.eq_ignore_ascii_case("exe"));
    let is_closed = closed.iter().flatten().any(|folder| Path::new(&lower(target)).starts_with(lower(folder)));
    is_program && target.is_absolute() && !is_closed && !target.to_string_lossy().contains('%') && more.trim().is_empty()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_shortcut_that_does_more_than_open_a_program_is_left_out() {
        assert!(is_plain(Path::new(r"D:\games\RDR2\PlayRDR2.exe"), ""));
        let windows = std::env::var("WINDIR").unwrap();
        for (target, more) in [(format!(r"{windows}\System32\cmd.exe"), ""), (r"D:\python\python.exe".into(), "C:/evil.py"), (r"D:\a\evil.bat".into(), ""), (known(&FOLDERID_Downloads).unwrap().join("evil.exe").to_string_lossy().into_owned(), ""), (r"%WINDIR%\System32\cmd.exe".into(), "")] {
            assert!(!is_plain(Path::new(&target), more), "{target}");
        }
    }

    #[test]
    fn the_link_of_a_game_is_read_in_either_way_of_writing_letters() {
        let folder = std::env::temp_dir().join(format!("island-links-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let written = "[InternetShortcut]\r\nURL=com.epicgames.launcher://apps/a:b:Heather?action=launch\r\n";
        let wide: Vec<u8> = [0xff, 0xfe].into_iter().chain(written.encode_utf16().flat_map(u16::to_le_bytes)).collect();
        for (name, bytes) in [("Red Dead.url", wide), ("Other.url", written.as_bytes().to_vec())] {
            let file = folder.join(name);
            std::fs::write(&file, bytes).unwrap();
            assert_eq!(program_of(&file).unwrap().address, "com.epicgames.launcher://apps/a:b:Heather?action=launch", "{name}");
        }
        let page = folder.join("Page.url");
        std::fs::write(&page, "[InternetShortcut]\nURL=https://a.com\n").unwrap();
        assert!(program_of(&page).is_none());
        std::fs::remove_dir_all(folder).unwrap();
    }
}
