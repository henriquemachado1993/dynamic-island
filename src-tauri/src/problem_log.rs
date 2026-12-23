//! A record of what went wrong, kept on this computer to be looked into later. Off until the user turns it on, and
//! never sent. It takes errors and codes, not what the user writes, copies or reads.

use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
use windows::Win32::System::SystemInformation::GetLocalTime;
use winreg::enums::HKEY_LOCAL_MACHINE;
use winreg::RegKey;

/// The file starts over at this size and the one before is kept, so both take at most twice this.
const FULL_AT: u64 = 256 * 1024;
const LONGEST: usize = 1500;
/// The same problem again and again, such as once a second, is written once in this time.
const SAME_AGAIN_AFTER: Duration = Duration::from_secs(300);
const TOKEN_STARTS: [&str; 6] = ["ghp_", "gho_", "ghu_", "ghs_", "github_pat_", "sk-"];

struct Log { file: PathBuf, told: HashMap<String, Instant> }

/// None while it is off.
static LOG: Mutex<Option<Log>> = Mutex::new(None);

impl Log {
    fn older(&self) -> PathBuf {
        self.file.with_extension("old.log")
    }

    fn is_news(&mut self, line: &str, now: Instant) -> bool {
        self.told.retain(|_, at| now.duration_since(*at) < SAME_AGAIN_AFTER);
        self.told.insert(line.to_string(), now).is_none()
    }

    fn write(&mut self, when: &str, line: &str) -> std::io::Result<()> {
        if !self.is_news(line, Instant::now()) {
            return Ok(());
        }
        if self.file.metadata().is_ok_and(|file| file.len() >= FULL_AT) {
            fs::rename(&self.file, self.older())?;
        }
        let mut file: File = OpenOptions::new().create(true).append(true).open(&self.file)?;
        writeln!(file, "{when} {line}")
    }
}

fn hide_tokens(text: &str) -> String {
    let is_token = |word: &str| TOKEN_STARTS.iter().any(|start| word.contains(start));
    text.split(' ').map(|word| if is_token(word) { "(hidden)" } else { word }).collect::<Vec<_>>().join(" ")
}

/// Without the name of the user, on one line and not too long.
fn cleaned(text: &str, home: &str) -> String {
    let mut text = text.to_string();
    for written in [home.to_string(), home.replace('\\', "/"), home.replace('\\', "\\\\")] {
        if !written.is_empty() {
            text = text.replace(&written, "%USERPROFILE%");
        }
    }
    let lines: Vec<&str> = text.lines().map(str::trim).filter(|line| !line.is_empty()).collect();
    hide_tokens(&lines.join(" | ")).chars().take(LONGEST).collect()
}

fn time_now() -> String {
    let t = unsafe { GetLocalTime() };
    format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond)
}

/// Where it happened and what is known of it. Costs nothing while the log is off.
pub fn note(place: &str, what: impl FnOnce() -> String) {
    let mut log = LOG.lock().unwrap_or_else(|broken| broken.into_inner());
    if let Some(log) = log.as_mut() {
        let home = std::env::var("USERPROFILE").unwrap_or_default();
        let _ = log.write(&time_now(), &format!("[{place}] {}", cleaned(&what(), &home)));
    }
}

/// What a command line program answered, with its code as Windows and winget document it.
pub fn answer(code: Option<i32>, out: &str, err: &str) -> String {
    // The bars and spinners of a download are drawn with other signs.
    let said = |text: &str| text.split(['\n', '\r']).map(str::trim).filter(|line| line.chars().filter(|c| c.is_alphabetic()).count() > 3).collect::<Vec<_>>().join("\n");
    let code = code.map_or("no code".into(), |code| format!("code {code} (0x{:08X})", code as u32));
    format!("{code}\n{}\n{}", said(out), said(err))
}

fn windows_version() -> String {
    let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion") else { return "?".into() };
    let build: String = key.get_value("CurrentBuildNumber").unwrap_or_default();
    format!("{build}.{}", key.get_value::<u32, _>("UBR").unwrap_or_default())
}

/// A part of the island that stops by a mistake of ours says where.
pub fn watch_panics() {
    let usual = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |panic| {
        usual(panic);
        note("panic", || panic.to_string());
    }));
}

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|folder| folder.join("problems.log"))
}

fn both_files(app: &AppHandle) -> Vec<PathBuf> {
    file_of(app).map(|file| vec![file.with_extension("old.log"), file]).unwrap_or_default()
}

/// Turned off, what was already written stays until the user deletes it.
#[tauri::command]
pub fn switch_problem_log(app: AppHandle, on: bool) {
    let was_on = LOG.lock().unwrap_or_else(|broken| broken.into_inner()).is_some();
    if on == was_on {
        return;
    }
    let file = on.then(|| file_of(&app)).flatten();
    if let Some(folder) = file.as_ref().and_then(|file| file.parent()) {
        let _ = fs::create_dir_all(folder);
    }
    *LOG.lock().unwrap_or_else(|broken| broken.into_inner()) = file.map(|file| Log { file, told: HashMap::new() });
    note("start", || format!("Dynamic Island {}, Windows {}", app.package_info().version, windows_version()));
}

#[tauri::command(async)]
pub fn note_problem(place: String, what: String) {
    note(&place, || what);
}

/// How many bytes there are to look at.
#[tauri::command]
pub fn problem_log_size(app: AppHandle) -> u64 {
    both_files(&app).iter().filter_map(|file| file.metadata().ok()).map(|file| file.len()).sum()
}

#[tauri::command(async)]
pub fn copy_problem_log(app: AppHandle) -> Result<(), String> {
    let text: String = both_files(&app).iter().filter_map(|file| fs::read_to_string(file).ok()).collect();
    crate::shell::copy_text(text)
}

#[tauri::command]
pub fn open_problem_log(app: AppHandle) {
    if let Some(file) = both_files(&app).into_iter().rev().find(|file| file.is_file()) {
        crate::shell::open_path(file.to_string_lossy().into_owned());
    }
}

#[tauri::command]
pub fn delete_problem_log(app: AppHandle) {
    let mut log = LOG.lock().unwrap_or_else(|broken| broken.into_inner());
    if let Some(log) = log.as_mut() {
        log.told.clear();
    }
    for file in both_files(&app) {
        let _ = fs::remove_file(file);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn log_in(name: &str) -> Log {
        let folder = std::env::temp_dir().join(format!("island-{name}-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        Log { file: folder.join("problems.log"), told: HashMap::new() }
    }

    #[test]
    fn neither_the_user_nor_a_token_is_written() {
        let text = "cannot open C:\\Users\\ana\\a.txt or C:/Users/ana/b\r\n\r\n  token gho_abc123 refused";
        assert_eq!(cleaned(text, r"C:\Users\ana"), r"cannot open %USERPROFILE%\a.txt or %USERPROFILE%/b | token (hidden) refused");
        assert_eq!(cleaned(&"á".repeat(5000), "").chars().count(), LONGEST);
    }

    #[test]
    fn a_program_answer_keeps_its_code_and_words_but_not_the_progress_bar() {
        let said = answer(Some(-1978335189), "  ██▒▒ 12%\r  -  \r\nNo applicable update found\n", "");
        assert!(said.contains("0x8A15002B") && said.contains("No applicable update found"));
        assert!(!said.contains('█'));
    }

    #[test]
    fn the_same_problem_is_written_once_for_a_while() {
        let (mut log, now) = (log_in("same"), Instant::now());
        assert!(log.is_news("a", now) && !log.is_news("a", now) && log.is_news("b", now));
        assert!(log.is_news("a", now + SAME_AGAIN_AFTER));
    }

    #[test]
    fn full_it_starts_over_and_keeps_only_the_one_before() {
        let mut log = log_in("full");
        fs::write(&log.file, vec![b'x'; FULL_AT as usize]).unwrap();
        log.write("now", "[place] new").unwrap();
        assert_eq!(fs::read_to_string(&log.file).unwrap(), "now [place] new\n");
        assert_eq!(log.older().metadata().unwrap().len(), FULL_AT);
        fs::remove_dir_all(log.file.parent().unwrap()).unwrap();
    }

    #[test]
    fn off_nothing_is_even_put_together() {
        note("place", || panic!("asked while off"));
    }
}
