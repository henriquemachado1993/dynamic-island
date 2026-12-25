//! Running a script, only in the mode without limits and after a click. What the user read is what runs, and stopping it
//! ends all that it opened. Nothing here can take back what it did.

use super::documents::decoded;
use super::found_files::{Seen, CHANGED};
use super::places::Places;
use super::{text, Done, Prepared};
use crate::footprint::roles::{self, Role};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use crate::rick::minds::Stop;
use crate::rick::passwords::clean;
use crate::rick::voice::speech::tied_program::Tie;
use serde_json::{json, Value};
use std::fs::{File, OpenOptions};
use std::io::Read;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use windows::Win32::Globalization::{MultiByteToWideChar, CP_OEMCP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS};
use windows::Win32::Storage::FileSystem::FILE_SHARE_READ;
use windows::Win32::System::Threading::CREATE_NO_WINDOW;
use windows::Win32::UI::Shell::IsUserAnAdmin;

/// More than this nobody reads before a click.
const LONGEST: usize = 20_000;
const LASTS: Duration = Duration::from_secs(300);
const LOOKS_EVERY: Duration = Duration::from_millis(50);
/// What it opened may keep its output open after it ended.
const LAST_WORDS_IN: Duration = Duration::from_millis(500);
const MOST_TOLD: usize = 5000;
const MOST_KEPT: usize = 200_000;
/// They can make a line look like another one on the screen. The last two end a line in JavaScript, and on the screen they
/// do not: what comes after a comment would look like part of it.
const HIDES: &[char] = &['\u{ad}', '\u{61c}', '\u{180e}', '\u{feff}', '\u{200b}', '\u{200c}', '\u{200d}', '\u{200e}', '\u{200f}', '\u{202a}', '\u{202b}', '\u{202c}', '\u{202d}', '\u{202e}', '\u{2060}', '\u{2066}', '\u{2067}', '\u{2068}', '\u{2069}', '\u{2028}', '\u{2029}'];

fn hides_something(script: &str) -> bool { script.chars().any(|letter| HIDES.contains(&letter) || (letter.is_control() && !['\n', '\r', '\t'].contains(&letter))) }

/// Letters of two bytes, which only PowerShell reads. The others would run the bytes, and not what is on the screen.
fn is_read_otherwise(path: &Path, bytes: &[u8]) -> bool {
    let is_wide = bytes.starts_with(&[0xff, 0xfe]) || bytes.starts_with(&[0xfe, 0xff]);
    is_wide && !path.extension().is_some_and(|kind| kind.eq_ignore_ascii_case("ps1"))
}

/// The Store puts a program with the name of Python that only offers to install it.
fn python() -> Option<PathBuf> {
    [["py.exe"], ["python.exe"]].iter().filter_map(|name| find_program(name)).find(|program| {
        let mut command = Command::new(program);
        command.arg("--version");
        run_quietly(command, Duration::from_secs(5)).is_some_and(|said| said.out.starts_with("Python 3"))
    })
}
fn of_windows(path: &str) -> PathBuf { PathBuf::from(std::env::var_os("SystemRoot").unwrap_or(r"C:\Windows".into())).join("System32").join(path) }

/// Through the console, in the letters of today when the file is saved in them: accents would be lost in those of the
/// old one, both in what it reads and in what it writes.
fn in_the_console(order: &str, is_utf8: bool) -> Command {
    let mut command = Command::new(of_windows("cmd.exe"));
    let letters = if is_utf8 { format!("\"{}\" 65001>nul & ", of_windows("chcp.com").display()) } else { String::new() };
    command.raw_arg(format!("/d /v:off /s /c \"{letters}{order}\""));
    command
}

fn command_for(path: &Path, is_utf8: bool) -> Result<Command, String> {
    let missing = |name: &str| format!("{name} is not installed, and this script needs it. Tell the user");
    let mut command = match path.extension().unwrap_or_default().to_string_lossy().to_lowercase().as_str() {
        kind @ ("ps1" | "bat" | "cmd") => {
            // Between two of these the name would become the value of a variable, and another file would run.
            let name = path.to_str().filter(|name| !name.contains('%')).ok_or("a script of this kind cannot have % in its path")?;
            let order = if kind == "ps1" { format!("\"{}\" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File \"{name}\"", of_windows(r"WindowsPowerShell\v1.0\powershell.exe").display()) } else { format!("\"{name}\"") };
            in_the_console(&order, is_utf8)
        }
        // Apart from the files beside it, which the user did not read.
        "py" => { let mut command = Command::new(python().ok_or_else(|| missing("Python"))?); command.args(["-I", "-X", "utf8"]).arg(path); command }
        "js" => { let mut command = Command::new(find_program(&["node.exe"]).ok_or_else(|| missing("Node.js"))?); command.arg(path); command }
        _ => return Err("only scripts of PowerShell, Windows (.bat and .cmd), Python and JavaScript can run".into()),
    };
    // Windows would look for a program in the folder of the script first, where a downloaded one may have a known name.
    command.env("NoDefaultCurrentDirectoryInExePath", "1").current_dir(path.parent().unwrap_or(path));
    command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).creation_flags(CREATE_NO_WINDOW.0);
    Ok(command)
}

/// While this is open nobody can write in the file, move it or put another in its place.
fn held(path: &Path) -> Result<(File, Vec<u8>), String> {
    let mut file = OpenOptions::new().read(true).share_mode(FILE_SHARE_READ.0).open(path).map_err(|_| "another program has it open")?;
    let mut bytes = vec![];
    file.read_to_end(&mut bytes).map_err(|error| error.to_string())?;
    Ok((file, bytes))
}

/// Python and Node write UTF-8, and the programs of Windows write in the letters of the old console.
fn letters(bytes: &[u8]) -> String {
    if let Ok(text) = std::str::from_utf8(bytes) { return text.into() }
    let mut wide = vec![0; bytes.len()];
    let count = unsafe { MultiByteToWideChar(CP_OEMCP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS(0), bytes, Some(&mut wide)) };
    String::from_utf16_lossy(&wide[..count.max(0) as usize])
}
/// The end of it, where the errors are.
fn told(bytes: &[u8]) -> String {
    let text = clean(letters(bytes).trim());
    let left_out = text.chars().count().saturating_sub(MOST_TOLD);
    text.chars().skip(left_out).collect()
}

type Heard = Arc<Mutex<Vec<u8>>>;
fn hear(mut from: impl Read + Send + 'static) -> (Heard, std::thread::JoinHandle<()>) {
    let heard = Heard::default();
    let kept = heard.clone();
    let reading = std::thread::spawn(move || {
        let mut piece = [0; 8192];
        while let Ok(size @ 1..) = from.read(&mut piece) {
            let mut kept = kept.lock().unwrap();
            kept.extend_from_slice(&piece[..size]);
            let extra = kept.len().saturating_sub(MOST_KEPT);
            kept.drain(..extra);
        }
    });
    (heard, reading)
}

/// Its code when it ended by itself, or why it was ended.
fn wait(child: &mut Child, stop: &Stop, lasts: Duration) -> Result<Option<i32>, &'static str> {
    let started = Instant::now();
    loop {
        if let Ok(Some(status)) = child.try_wait() { return Ok(status.code()) }
        if stop.is_asked() { return Err("the user stopped it before the end") }
        if started.elapsed() > lasts { return Err("it took too long and was stopped before the end") }
        std::thread::sleep(LOOKS_EVERY);
    }
}

fn run_script(mut command: Command, stop: &Stop, lasts: Duration) -> Result<Value, String> {
    let mut child = command.spawn().map_err(|error| format!("it did not start: {error}"))?;
    let tie = match Tie::to(&child) { Ok(tie) => tie, Err(error) => { let _ = child.kill(); return Err(error.message()) } };
    roles::note(child.id(), Role::Script, "");
    let (out, reading) = hear(child.stdout.take().ok_or("it did not start")?);
    let (errors, reading_errors) = hear(child.stderr.take().ok_or("it did not start")?);
    let ended = wait(&mut child, stop, lasts);
    // What it opened for the user, such as a program, stays when it ended by itself.
    if ended.is_ok() { tie.let_go() } else { drop(tie); let _ = child.wait(); }
    let since = Instant::now();
    while !(reading.is_finished() && reading_errors.is_finished()) && since.elapsed() < LAST_WORDS_IN { std::thread::sleep(LOOKS_EVERY) }
    let (out, errors) = (told(&out.lock().unwrap()), told(&errors.lock().unwrap()));
    Ok(match ended {
        Ok(code) => json!({ "exit_code": code, "worked": code == Some(0), "output": out, "errors": errors }),
        Err(why) => json!({ "worked": false, "stopped": why, "output": out, "errors": errors }),
    })
}

pub fn run(input: &Value, places: Places) -> Result<Prepared, String> {
    let path = places.existing(text(input, "path"))?;
    if !path.is_file() { return Err("it is a folder".into()) }
    places.may_run(&path)?;
    if unsafe { IsUserAnAdmin() }.as_bool() { return Err("the island is open as administrator, and scripts never run like that. Tell the user to open it in the usual way".into()) }
    let (_, bytes) = held(&path)?;
    if is_read_otherwise(&path, &bytes) { return Err("it is saved as UTF-16, so what runs would not be what the user reads. Tell the user to save it as UTF-8".into()) }
    let command = command_for(&path, std::str::from_utf8(&bytes).is_ok())?;
    let script = decoded(&bytes).ok_or("it is not text")?;
    if script.chars().count() > LONGEST { return Err("it is too long for the user to read before allowing it".into()) }
    if hides_something(&script) { return Err("it has letters that do not show on the screen, so what it does could be hidden. Tell the user".into()) }
    let facts = json!({ "items": [Seen::look(&path)?.facts(&places)], "text": script });
    Ok(Prepared::new(facts, move |stop| {
        let (_file, now) = held(&path)?;
        if now != bytes { return Err(CHANGED.into()) }
        run_script(command, stop, LASTS).map(Done::telling)
    }))
}

#[cfg(test)]
mod tests {
    use super::super::places::tests::Computer;
    use super::*;

    fn ask(computer: &Computer, path: &str) -> Result<Prepared, String> { run(&json!({ "path": path }), Places::under(&computer.home()).unwrap().with_scripts(true)) }
    fn done(computer: &Computer, path: &str) -> Value { (ask(computer, path).unwrap().act)(&Stop::default()).unwrap().result }

    #[test]
    fn it_runs_where_it_is_and_tells_what_it_wrote() {
        let computer = Computer::new("script & run");
        computer.put("Documents/a b/oi.bat", "@echo off\r\necho hello> made.txt\r\necho não\r\nexit /b 3\r\n");
        let result = done(&computer, "Documents/a b/oi.bat");
        assert_eq!((&result["exit_code"], &result["worked"], &result["output"]), (&json!(3), &json!(false), &json!("não")));
        assert!(computer.home().join("Documents/a b/made.txt").exists());
        computer.put("Documents/oi.ps1", "\u{feff}Write-Output \"ação\"\r\nWrite-Output 'senha: gato1234'");
        let result = done(&computer, "Documents/oi.ps1");
        assert_eq!(result["worked"], true, "{result}");
        assert!(result["output"].as_str().unwrap().starts_with("ação") && !result.to_string().contains("gato1234"), "{result}");
    }

    #[test]
    fn a_program_opened_by_a_script_stays_and_does_not_hold_the_answer() {
        let computer = Computer::new("script-opens");
        computer.put("Documents/a.bat", "@start \"\" /b cmd /c \"ping -n 3 127.0.0.1 >nul & echo x> later.txt\"\r\n@echo opened\r\n");
        let started = Instant::now();
        assert_eq!(done(&computer, "Documents/a.bat")["output"], "opened");
        assert!(started.elapsed() < Duration::from_secs(2));
        std::thread::sleep(Duration::from_secs(3));
        assert!(computer.home().join("Documents/later.txt").exists());
    }

    #[test]
    fn a_script_that_breaks_says_why() {
        let computer = Computer::new("script-breaks");
        computer.put("Documents/a.ps1", "throw 'no disk'");
        let result = done(&computer, "Documents/a.ps1");
        assert!(result["worked"] == false && result["errors"].as_str().unwrap().contains("no disk"), "{result}");
    }

    #[test]
    fn python_and_node_run_when_they_are_here() {
        let computer = Computer::new("script-others");
        for (file, words) in [("Documents/a.py", "print('ação')"), ("Documents/a.js", "console.log('ação')")] {
            computer.put(file, words);
            match ask(&computer, file) { Ok(prepared) => assert_eq!((prepared.act)(&Stop::default()).unwrap().result["output"], "ação", "{file}"), Err(why) => assert!(why.contains("not installed"), "{why}") }
        }
    }

    #[test]
    fn what_changed_after_it_was_read_does_not_run() {
        let computer = Computer::new("script-late");
        let path = computer.put("Documents/a.bat", "@echo one");
        let prepared = ask(&computer, "Documents/a.bat").unwrap();
        assert_eq!(prepared.facts["text"], "@echo one");
        std::fs::write(&path, "@echo two").unwrap();
        assert_eq!((prepared.act)(&Stop::default()).err().unwrap(), CHANGED);
    }

    #[test]
    fn nobody_changes_it_while_it_runs() {
        let computer = Computer::new("script-held");
        let path = computer.put("Documents/a.bat", "@echo one");
        let (file, _) = held(&path).unwrap();
        assert!(std::fs::write(&path, "x").is_err() && std::fs::remove_file(&path).is_err() && std::fs::rename(&path, path.with_extension("old")).is_err());
        drop(file);
        assert!(std::fs::write(&path, "x").is_ok());
    }

    #[test]
    fn stopping_it_ends_what_it_opened_too() {
        let computer = Computer::new("script-stop");
        let mark = computer.home().join("Documents/late.txt");
        // The second program is the one that would leave the mark.
        computer.put("Documents/a.bat", "@echo off\r\necho begun\r\ncmd /c \"ping -n 4 127.0.0.1 >nul & echo x> late.txt\"\r\n");
        let command = || command_for(&computer.home().join("Documents/a.bat"), true).unwrap();
        let result = run_script(command(), &Stop::default(), Duration::from_millis(700)).unwrap();
        assert!(result["stopped"].as_str().unwrap().contains("too long") && result["output"] == "begun", "{result}");
        let stop = Stop::default();
        stop.ask();
        assert!(run_script(command(), &stop, LASTS).unwrap()["stopped"].as_str().unwrap().contains("the user"));
        std::thread::sleep(Duration::from_secs(4));
        assert!(!mark.exists());
    }

    #[test]
    fn what_cannot_be_read_well_or_is_out_of_place_does_not_run() {
        let computer = Computer::new("script-refused");
        for (file, words) in [("Documents/a.exe", "x"), ("Documents/a.vbs", "x"), ("Documents/a.txt", "x"), ("AppData/a.bat", "x"), ("Documents/%TEMP%.bat", "x"), ("Documents/b.bat", "echo a\u{202e}b"), ("Documents/c.bat", "echo a\u{8}b"), ("Documents/d.js", "// a\u{2028}evil()"), ("Documents/e.js", "// a\u{2029}evil()")] { computer.put(file, words); assert!(ask(&computer, &format!("Home/{file}")).is_err(), "{file}") }
        computer.put("Documents/long.bat", &"rem\n".repeat(LONGEST));
        assert!(ask(&computer, "Documents/long.bat").is_err());
        computer.put("Documents/ok.bat", "@echo ok");
        assert!(run(&json!({ "path": "Documents/ok.bat" }), Places::under(&computer.home()).unwrap()).is_err(), "not in the other modes");
    }

    #[test]
    fn a_script_in_letters_its_program_does_not_read_is_refused() {
        let computer = Computer::new("script-wide");
        let words = "Write-Output 'ok'\r\n";
        for (is_big, mark) in [(false, [0xff, 0xfe]), (true, [0xfe, 0xff])] {
            let bytes: Vec<u8> = mark.into_iter().chain(words.encode_utf16().flat_map(|letter| if is_big { letter.to_be_bytes() } else { letter.to_le_bytes() })).collect();
            for (file, runs) in [("Documents/a.bat", false), ("Documents/a.cmd", false), ("Documents/a.js", false), ("Documents/a.py", false), ("Documents/a.ps1", true)] {
                std::fs::write(computer.put(file, ""), &bytes).unwrap();
                if runs { assert_eq!(done(&computer, file)["output"], "ok") } else { assert!(ask(&computer, file).err().unwrap().contains("UTF-16"), "{file}") }
            }
        }
    }

    #[test]
    fn only_the_end_of_a_long_output_is_told() {
        let long = format!("{}the error", "a\n".repeat(MOST_TOLD));
        assert!(told(long.as_bytes()).ends_with("the error") && told(long.as_bytes()).chars().count() == MOST_TOLD);
    }
}
