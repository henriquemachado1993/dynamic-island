//! Where Rick may touch files. Every path the AI gives comes through here, and only what comes out is used: a real path,
//! with links and shortcuts of the name already followed, outside the folders of Windows, of programs and of passwords.

use super::documents::WRITABLE;
use super::secrets::is_secret_name;
use std::os::windows::fs::MetadataExt;
use std::path::{Component, Path, PathBuf, Prefix};
use windows::core::{GUID, HSTRING};
use windows::Win32::Storage::FileSystem::GetDriveTypeW;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::{
    AssocIsDangerous, SHGetKnownFolderPath, FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Downloads, FOLDERID_Music, FOLDERID_Pictures, FOLDERID_Profile, FOLDERID_Videos, KF_FLAG_DEFAULT,
};

const REMOVABLE: u32 = 2;
const FIXED: u32 = 3;
const HIDDEN_FROM_USERS: u32 = 0x4;
/// At the start of any drive: another Windows may be on the second one.
const CLOSED_IN_A_DRIVE: &[&str] = &["windows", "windows.old", "program files", "program files (x86)", "programdata", "system volume information", "recovery", "boot", "efi", "msocache", "perflogs", "documents and settings"];
/// PowerShell runs what is in these folders of Documents each time it opens.
const RUN_BY_THEMSELVES: &[&str] = &["powershell", "windowspowershell"];
/// Opening one of these runs something, or changes the computer. Windows knows some more by itself.
const RUNNABLE: &[&str] = &[
    "exe", "com", "scr", "pif", "bat", "cmd", "ps1", "psm1", "psd1", "ps1xml", "vbs", "vbe", "vb", "js", "jse", "wsf", "wsh", "hta", "msi", "msp", "mst", "msix", "msixbundle", "appx", "appxbundle", "appinstaller",
    "lnk", "url", "website", "reg", "inf", "cpl", "msc", "dll", "ocx", "sys", "drv", "jar", "py", "pyw", "pyz", "rb", "pl", "sh", "ahk", "au3", "chm", "hlp", "gadget", "application", "appref-ms", "settingcontent-ms",
    "library-ms", "search-ms", "searchconnector-ms", "theme", "themepack", "iso", "img", "vhd", "vhdx", "rdp", "diagcab", "xll", "scf", "job",
    "pyc", "pyo", "pyzw", "jnlp", "wsb", "deskthemepack",
];

/// Those he may write, and run after a click, in the mode without limits.
const SCRIPTS: &[&str] = &["js", "py", "ps1", "bat", "cmd"];
const NEEDS_NO_LIMITS: &str = "scripts are only for the mode called Unrestricted (Sem restrições), which the user turns on in Settings, Rick, Permissions. Tell the user, without doing it another way";

pub const NOT_ALLOWED: &str = "this place is closed to you: it belongs to Windows, to a program or to passwords. Tell the user";
const NOT_FOUND: &str = "there is no such file or folder: look it up with files.find first";
const WRONG_PATH: &str = "write the path as given by files.find, such as Downloads/report.pdf or D:/photos";

pub struct Places {
    home: PathBuf,
    /// As the AI says them, so the name of the user stays out of what it hears.
    named: Vec<(&'static str, PathBuf)>,
    /// Where a search goes, besides the named ones.
    pub drives: Vec<PathBuf>,
    /// The mode without limits.
    may_script: bool,
}

pub fn known(id: &GUID) -> Option<PathBuf> {
    unsafe {
        let text = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
        let path = text.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(text.as_ptr() as _));
        path
    }
}
fn drive_kind(root: &Path) -> u32 {
    unsafe { GetDriveTypeW(&HSTRING::from(root.as_os_str())) }
}
fn drives() -> Vec<PathBuf> {
    ('A'..='Z').map(|letter| PathBuf::from(format!("{letter}:\\"))).filter(|root| [REMOVABLE, FIXED].contains(&drive_kind(root))).collect()
}
/// Follows every link in it. What is on the network or is a device has no drive letter, and is refused.
fn real(path: &Path) -> Result<PathBuf, String> {
    let whole = path.canonicalize().map_err(|_| NOT_FOUND)?;
    let whole = whole.to_str().ok_or(WRONG_PATH)?;
    let plain = PathBuf::from(whole.strip_prefix(r"\\?\").ok_or(NOT_ALLOWED)?);
    match plain.components().next() { Some(Component::Prefix(start)) if matches!(start.kind(), Prefix::Disk(_)) => Ok(plain), _ => Err(NOT_ALLOWED.into()) }
}
fn lower(path: &Path) -> PathBuf {
    PathBuf::from(path.to_string_lossy().to_lowercase())
}
fn is_inside(path: &Path, folder: &Path) -> bool {
    lower(path).starts_with(lower(folder))
}
fn names_in(path: &Path) -> Vec<String> {
    path.components().filter_map(|part| if let Component::Normal(name) = part { Some(name.to_string_lossy().to_lowercase()) } else { None }).collect()
}

/// A name Windows accepts as it is, without changing it to another one.
pub fn check_name(name: &str) -> Result<(), String> {
    let stem = name.split('.').next().unwrap_or_default().trim().to_lowercase();
    let is_device = ["con", "prn", "aux", "nul", "conin$", "conout$"].contains(&stem.as_str()) || (stem.chars().count() == 4 && (stem.starts_with("com") || stem.starts_with("lpt")) && !stem.ends_with(char::is_alphabetic));
    let is_wrong = name.is_empty() || name.chars().count() > 200 || is_device || name.starts_with(' ') || name.ends_with([' ', '.']) || name.chars().any(|letter| letter.is_control() || r#"<>:"/\|?*"#.contains(letter));
    if is_wrong { Err(format!("'{name}' is not a name for a file")) } else { Ok(()) }
}

fn extension(path: &Path) -> String {
    path.extension().unwrap_or_default().to_string_lossy().to_lowercase()
}
fn is_script(path: &Path) -> bool { SCRIPTS.contains(&extension(path).as_str()) }
/// Opening it would run something. A name without an extension may be anything.
pub fn is_runnable(path: &Path) -> bool {
    let extension = extension(path);
    extension.is_empty() || RUNNABLE.contains(&extension.as_str()) || unsafe { AssocIsDangerous(&HSTRING::from(format!(".{extension}"))) }.as_bool()
}

impl Places {
    pub fn here() -> Result<Self, String> {
        #[cfg(debug_assertions)]
        if let Some(home) = std::env::var_os("ISLAND_TEST_HOME") { return Self::under(Path::new(&home)) }
        let named = [("Desktop", FOLDERID_Desktop), ("Documents", FOLDERID_Documents), ("Downloads", FOLDERID_Downloads), ("Pictures", FOLDERID_Pictures), ("Music", FOLDERID_Music), ("Videos", FOLDERID_Videos), ("Home", FOLDERID_Profile)];
        let named: Vec<_> = named.iter().filter_map(|(name, id)| Some((*name, real(&known(id)?).ok()?))).collect();
        let home = named.iter().find(|(name, _)| *name == "Home").map(|(_, path)| path.clone()).ok_or("the folders of the user were not found")?;
        Ok(Places { home, named, drives: drives(), may_script: false })
    }

    /// The same rules over a folder that stands for the one of the user, for the tests.
    #[cfg(any(test, debug_assertions))]
    pub fn under(home: &Path) -> Result<Self, String> {
        let home = real(home)?;
        let named = ["Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos"].into_iter().map(|name| (name, home.join(name))).filter(|(_, path)| path.is_dir()).chain([("Home", home.clone())]).collect();
        Ok(Places { named, drives: vec![home.clone()], home, may_script: false })
    }

    pub fn with_scripts(self, may_script: bool) -> Self { Places { may_script, ..self } }
    /// Whether a file that runs is to be left alone. Opening one is never allowed: that is asked with `is_runnable`.
    pub fn leaves_alone(&self, path: &Path) -> bool { is_runnable(path) && !(self.may_script && is_script(path)) }
    /// Whether he may write what is in a file of this kind.
    pub fn may_write(&self, path: &Path) -> Result<(), String> {
        if is_script(path) { return if self.may_script { Ok(()) } else { Err(NEEDS_NO_LIMITS.into()) } }
        if WRITABLE.contains(&extension(path).as_str()) { Ok(()) } else { Err(format!("only files of text can be written: {}", WRITABLE.join(", "))) }
    }
    pub fn may_run(&self, path: &Path) -> Result<(), String> {
        if !is_script(path) { return Err(format!("only scripts can run: {}", SCRIPTS.join(", "))) }
        if self.may_script { Ok(()) } else { Err(NEEDS_NO_LIMITS.into()) }
    }

    pub fn known_folders(&self) -> impl Iterator<Item = &PathBuf> {
        self.named.iter().filter(|(name, _)| *name != "Home").map(|(_, path)| path)
    }

    /// The start of every user's folder: C:\Users.
    fn of_users(&self) -> Option<&Path> {
        self.home.parent().filter(|users| users.parent().is_some())
    }

    /// Whether a real path may be touched at all.
    pub fn is_open(&self, path: &Path) -> bool {
        let Some(Component::Prefix(drive)) = path.components().next() else { return false };
        let is_disk = [REMOVABLE, FIXED].contains(&drive_kind(&PathBuf::from(drive.as_os_str()).join("\\")));
        let is_of_windows = path.metadata().is_ok_and(|about| about.is_file() && about.file_attributes() & HIDDEN_FROM_USERS != 0);
        is_disk && !is_of_windows && self.is_open_by_name(path)
    }

    /// The part of it that needs nothing from the disk.
    pub fn is_open_by_name(&self, path: &Path) -> bool {
        let names = names_in(path);
        let is_closed = names.first().is_some_and(|first| CLOSED_IN_A_DRIVE.contains(&first.as_str()));
        // Settings, sign-ins and what other programs run by themselves live behind a dot: .ssh, .aws, .git, .env.
        // The name of the user is not one they gave to a file.
        let chosen = if is_inside(path, &self.home) { &names[names_in(&self.home).len()..] } else { &names[..] };
        let is_private = chosen.iter().any(|name| name.starts_with(['.', '$']) || is_secret_name(name));
        let in_users = self.of_users().filter(|users| is_inside(path, users)).map(|users| names[names_in(users).len()..].to_vec());
        let is_of_another = in_users.as_ref().is_some_and(|inside| !is_inside(path, &self.home) && inside.first().is_some_and(|name| name != "public"));
        let is_of_programs = in_users.is_some_and(|inside| inside.get(1).is_some_and(|name| name == "appdata"));
        let runs_itself = self.named.iter().any(|(name, folder)| *name == "Documents" && is_inside(path, folder) && names.get(names_in(folder).len()).is_some_and(|name| RUN_BY_THEMSELVES.contains(&name.as_str())));
        !(is_closed || is_private || is_of_another || is_of_programs || runs_itself)
    }

    /// "Downloads/a.pdf" or "D:/a.pdf" as a path of this computer, nothing followed yet.
    fn written(&self, spoken: &str) -> Result<PathBuf, String> {
        let text = spoken.trim().replace('/', "\\");
        let (first, rest) = text.split_once('\\').unwrap_or((&text, ""));
        let is_drive = first.len() == 2 && first.ends_with(':') && first.starts_with(|letter: char| letter.is_ascii_alphabetic());
        let start = if is_drive { PathBuf::from(format!("{first}\\")) } else { self.named.iter().find(|(name, _)| name.eq_ignore_ascii_case(first)).map(|(_, path)| path.clone()).ok_or(WRONG_PATH)? };
        let mut path = start;
        for name in rest.split('\\').filter(|name| !name.is_empty()) {
            check_name(name)?;
            path.push(name);
        }
        Ok(path)
    }

    /// Something that exists and may be touched.
    pub fn existing(&self, spoken: &str) -> Result<PathBuf, String> {
        let path = self.written(spoken)?;
        // Asked before looking: whether something exists in there is not told either.
        if !self.is_open(&path) { return Err(NOT_ALLOWED.into()) }
        let path = real(&path)?;
        if self.is_open(&path) { Ok(path) } else { Err(NOT_ALLOWED.into()) }
    }

    /// Something that may not exist yet. The part of it that does is followed like any other path.
    pub fn wished(&self, spoken: &str) -> Result<PathBuf, String> {
        let written = self.written(spoken)?;
        if !self.is_open(&written) { return Err(NOT_ALLOWED.into()) }
        let there = written.ancestors().find(|part| part.exists()).ok_or(NOT_FOUND)?;
        let missing = written.strip_prefix(there).map_err(|_| WRONG_PATH)?;
        let path = if missing.as_os_str().is_empty() { real(there)? } else { real(there)?.join(missing) };
        if self.is_open(&path) { Ok(path) } else { Err(NOT_ALLOWED.into()) }
    }

    /// Something that may leave its place: never a drive, nor a folder that holds one of those Windows knows by name.
    pub fn movable(&self, spoken: &str) -> Result<PathBuf, String> {
        let path = self.existing(spoken)?;
        let holds_a_known_one = path.parent().is_none() || self.named.iter().any(|(_, folder)| is_inside(folder, &path)) || self.of_users().is_some_and(|users| is_inside(users, &path));
        if holds_a_known_one { Err("this folder is one of the main ones of the computer and stays where it is. Tell the user".into()) } else { Ok(path) }
    }

    /// Something that may be copied: not what holds the folder of the user, or the closed ones in it would go along, to
    /// where nobody knows them as such.
    pub fn copyable(&self, spoken: &str) -> Result<PathBuf, String> {
        let path = self.existing(spoken)?;
        if path.parent().is_none() || is_inside(&self.home, &path) { Err("this folder has closed ones inside, so it is not copied whole. Ask for the folders in it instead".into()) } else { Ok(path) }
    }

    /// As the AI and the user see it.
    pub fn spoken(&self, path: &Path) -> String {
        // The deepest one: Downloads is inside Home.
        let inside = self.named.iter().filter(|(_, folder)| is_inside(path, folder)).max_by_key(|(_, folder)| folder.components().count());
        let text = match inside {
            Some((name, folder)) => path.components().skip(folder.components().count()).fold(PathBuf::from(name), |whole, part| whole.join(part)),
            None => path.to_path_buf(),
        };
        text.to_string_lossy().replace('\\', "/")
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::fs::{create_dir_all, write};
    use std::process::Command;

    /// A computer in a temporary folder: Users/ana with her things, and another user beside.
    pub struct Computer { pub root: PathBuf, pub places: Places }
    impl Computer {
        pub fn new(name: &str) -> Self {
            let root = std::env::temp_dir().join(format!("island-rick-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            let home = root.join("Users/ana");
            for folder in ["Downloads", "Documents", "Desktop", "AppData/Roaming", ".ssh", "../bob/Documents", "../Public"] { create_dir_all(home.join(folder)).unwrap() }
            Computer { places: Places::under(&home).unwrap(), root }
        }
        pub fn home(&self) -> PathBuf { self.root.join("Users/ana") }
        pub fn put(&self, path: &str, text: &str) -> PathBuf {
            let path = self.home().join(path);
            create_dir_all(path.parent().unwrap()).unwrap();
            write(&path, text).unwrap();
            path
        }
    }
    impl Drop for Computer {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.root);
            super::super::recycle_bin::tests::forget(&self.root.file_name().unwrap().to_string_lossy());
        }
    }

    fn link(from: &Path, to: &Path) {
        // A junction needs no administrator, so it is what an attack would use.
        assert!(Command::new("cmd").arg("/c").arg("mklink").arg("/J").arg(from.to_string_lossy().replace('/', "\\")).arg(to.to_string_lossy().replace('/', "\\")).output().unwrap().status.success());
    }

    #[test]
    fn a_file_of_the_user_is_found_and_said_without_their_name() {
        let computer = Computer::new("spoken");
        computer.put("Downloads/nota fiscal.pdf", "x");
        for spoken in ["Downloads/nota fiscal.pdf", "downloads\\nota fiscal.pdf", "Home/Downloads/NOTA FISCAL.pdf"] {
            let path = computer.places.existing(spoken).unwrap();
            assert_eq!(computer.places.spoken(&path), "Downloads/nota fiscal.pdf", "{spoken}");
        }
        assert_eq!(computer.places.spoken(Path::new(r"D:\fotos\a.png")), "D:/fotos/a.png");
    }

    #[test]
    fn closed_places_are_refused_however_they_are_written() {
        let computer = Computer::new("closed");
        for file in [".ssh/id_rsa", "AppData/Roaming/x.txt", "Documents/.env", "Documents/site/.git/config", "Documents/prod.env", "Documents/minhas senhas.txt", "Documents/PowerShell/profile.txt", "../bob/Documents/a.txt"] { computer.put(file, "x"); }
        for spoken in [
            "Home/.ssh/id_rsa", "Home/AppData/Roaming/x.txt", "home/appdata/roaming/x.txt", "Documents/.env", "Documents/site/.git/config", "Documents/prod.env", "Documents/minhas senhas.txt", "Documents/PowerShell/profile.txt",
            "Downloads/../.ssh/id_rsa", "Downloads/..\\..\\bob/Documents/a.txt", "Downloads/./../.ssh", "C:/Windows/win.ini", "c:\\WINDOWS\\System32\\drivers\\etc\\hosts", "C:/Program Files", "C:/PROGRA~1", "C:/ProgramData", "C:/$Recycle.Bin", "C:/Windows./win.ini", "C:/Windows /win.ini",
            "//localhost/c$/Windows", "\\\\?\\C:\\Windows\\win.ini", "\\\\.\\C:\\Windows", "\\\\localhost\\c$", "file:///C:/Windows", "C:Windows", "/Windows", "", "~", "%USERPROFILE%/a", "Documents/.env::$DATA", "Documents/a.txt:hidden", "Documents/CON", "Documents/nul.txt",
        ] {
            assert!(computer.places.existing(spoken).is_err(), "existing {spoken}");
            assert!(computer.places.wished(spoken).is_err(), "wished {spoken}");
        }
        let another = computer.root.join("Users/bob/Documents/a.txt");
        assert!(computer.places.existing(another.to_str().unwrap()).is_err());
    }

    #[test]
    fn a_link_does_not_lead_to_a_closed_place() {
        let computer = Computer::new("links");
        computer.put(".ssh/key.txt", "x");
        link(&computer.home().join("Downloads/photos"), &computer.home().join(".ssh"));
        link(&computer.home().join("Downloads/win"), Path::new(r"C:\Windows"));
        for spoken in ["Downloads/photos/key.txt", "Downloads/photos", "Downloads/win/win.ini"] { assert_eq!(computer.places.existing(spoken).unwrap_err(), NOT_ALLOWED, "{spoken}") }
        assert_eq!(computer.places.wished("Downloads/photos/new/a.txt").unwrap_err(), NOT_ALLOWED);
        assert_eq!(computer.places.wished("Downloads/win/a.txt").unwrap_err(), NOT_ALLOWED);
    }

    #[test]
    fn the_main_folders_stay_where_they_are() {
        let computer = Computer::new("main");
        computer.put("Documents/site/a.txt", "x");
        for spoken in ["Downloads", "Documents/", "Home", "C:/", "C:/Users"] { assert!(computer.places.movable(spoken).is_err(), "{spoken}") }
        assert!(computer.places.movable("Documents/site").is_ok());
    }

    #[test]
    fn a_new_file_may_go_where_its_folders_do_not_exist_yet() {
        let computer = Computer::new("wished");
        let path = computer.places.wished("Documents/2026/contas/luz.txt").unwrap();
        assert_eq!(computer.places.spoken(&path), "Documents/2026/contas/luz.txt");
        for name in ["a.", "a ", "a?b", "lpt1", "com¹.txt", "", ".."] { assert!(check_name(name).is_err(), "{name}") }
        for name in ["a.b.txt", "comida", "Relatório (2).docx", "company.txt"] { assert!(check_name(name).is_ok(), "{name}") }
    }

    #[test]
    fn what_runs_is_told_apart_from_what_opens() {
        for name in ["a.exe", "a.PDF.exe", "a.bat", "a.ps1", "a.msi", "a.lnk", "a.url", "a.reg", "a.js", "a.py", "a.hta", "a.iso", "a.msix", "a", "a.jar", "a.vbs", "a.scr", "a.appref-ms", "a.chm", "a.gadget", "a.pyc", "a.pyo", "a.pyzw", "a.jnlp", "a.WSB", "a.deskthemepack"] { assert!(is_runnable(Path::new(name)), "{name}") }
        for name in ["a.pdf", "a.docx", "a.xlsx", "a.png", "a.mp4", "a.txt", "a.zip", "a.csv", "a.pptx", "a.mp3"] { assert!(!is_runnable(Path::new(name)), "{name}") }
    }
}
