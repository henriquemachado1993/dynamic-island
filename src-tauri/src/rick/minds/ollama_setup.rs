//! Leaving Ollama ready for Rick: opening it, and downloading a model that this computer can take.

use super::ollama::{connect, is_running, models};
use crate::installed::find_program;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

const OPENS_WITHIN: Duration = Duration::from_secs(30);
const LOOKS_EVERY: Duration = Duration::from_millis(300);
/// A download that says nothing for this long has stopped.
const SPEAKS_WITHIN: Duration = Duration::from_secs(120);

pub struct Suggested { pub name: &'static str, pub megabytes: u64 }
/// Both were tried with the phrases of Rick. The big one gets more of them right.
const BIG: Suggested = Suggested { name: "qwen3:8b", megabytes: 5200 };
const SMALL: Suggested = Suggested { name: "qwen3:4b", megabytes: 2500 };
/// It has to fit whole in the graphics card, with room for the conversation and for what is on the screen.
const ROOM_FOR_BIG: u64 = 7_500_000_000;
const ROOM_FOR_SMALL: u64 = 3_800_000_000;

fn suited_to(card_memory: u64) -> &'static Suggested {
    if card_memory >= ROOM_FOR_BIG { &BIG } else { &SMALL }
}
#[derive(serde::Serialize)]
pub struct Plan { model: &'static str, megabytes: u64, is_slow_here: bool }
pub fn plan() -> Plan {
    let memory = crate::gpu::most_memory();
    let suggested = suited_to(memory);
    Plan { model: suggested.name, megabytes: suggested.megabytes, is_slow_here: memory < ROOM_FOR_SMALL }
}

/// What the page reads as the user's own choice, and not as a failure.
const STOPPED: &str = "stopped";
static IS_STOPPED: AtomicBool = AtomicBool::new(false);
static IS_AT_WORK: AtomicBool = AtomicBool::new(false);
pub fn stop() { IS_STOPPED.store(true, Ordering::Relaxed) }

/// Its app stays by the clock and brings the server with it. Without the app, the server alone will do.
fn open_it() -> Result<(), String> {
    if is_running() { return Ok(()) }
    let server = find_program(&["ollama.exe"]).ok_or("Ollama is not installed")?;
    let app = server.with_file_name("ollama app.exe");
    let mut command = if app.is_file() { Command::new(app) } else { let mut command = Command::new(server); command.arg("serve"); command };
    command.creation_flags(CREATE_NO_WINDOW.0).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|error| error.to_string())?;
    wait_until(is_running, &IS_STOPPED)
}
fn wait_until(is_open: impl Fn() -> bool, stop: &AtomicBool) -> Result<(), String> {
    let asked = Instant::now();
    while asked.elapsed() < OPENS_WITHIN {
        if stop.load(Ordering::Relaxed) { return Err(STOPPED.into()) }
        if is_open() { return Ok(()) }
        std::thread::sleep(LOOKS_EVERY)
    }
    Err("Ollama did not open".into())
}

/// The next line, or nothing at the end. `from` gives up often, so that stopping is noticed also while nothing comes.
fn next_line(from: &mut impl BufRead, stop: &AtomicBool) -> Result<Option<String>, String> {
    let (mut line, asked) = (Vec::new(), Instant::now());
    loop {
        if stop.load(Ordering::Relaxed) { return Err(STOPPED.into()) }
        // What came before it gave up stays in `line`.
        match from.read_until(b'\n', &mut line) {
            Ok(0) if line.is_empty() => return Ok(None),
            Ok(_) => return Ok(Some(String::from_utf8_lossy(&line).trim_end().into())),
            Err(error) if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) && asked.elapsed() < SPEAKS_WITHIN => {}
            Err(error) => return Err(error.to_string()),
        }
    }
}

#[derive(Debug, PartialEq)]
enum News { Percent(u64), Done, Failed(String), Nothing }
/// The model comes in pieces, and one of them is nearly all of it.
fn read_news(line: &str, whole: u64) -> News {
    let Ok(news) = serde_json::from_str::<Value>(line) else { return News::Nothing };
    if let Some(why) = news["error"].as_str() { return News::Failed(why.into()) }
    if news["status"] == "success" { return News::Done }
    match (news["completed"].as_u64(), news["total"].as_u64()) { (Some(done), Some(total)) if total * 2 > whole => News::Percent((done * 100 / total).min(100)), _ => News::Nothing }
}

/// Closing the connection is how Ollama knows to stop. What already came is not lost: it goes on from there next time.
fn download(model: &Suggested, mut tell: impl FnMut(u64)) -> Result<(), String> {
    let mut stream = connect().ok_or("Ollama is closed")?;
    stream.set_read_timeout(Some(LOOKS_EVERY)).map_err(|error| error.to_string())?;
    let body = json!({ "model": model.name, "stream": true }).to_string();
    write!(stream, "POST /api/pull HTTP/1.0\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len()).map_err(|error| error.to_string())?;
    let (mut told, mut answer) = (None, BufReader::new(stream));
    while let Some(line) = next_line(&mut answer, &IS_STOPPED)? {
        match read_news(&line, model.megabytes * 1_000_000) {
            News::Percent(percent) if told != Some(percent) => { told = Some(percent); tell(percent) }
            News::Done => return Ok(()),
            News::Failed(why) => return Err(why),
            _ => {}
        }
    }
    Err("the download stopped in the middle".into())
}

/// Returns why it is not ready, or nothing. A computer that already has a model gets no other.
pub fn prepare(tell: impl FnMut(u64)) -> Option<String> {
    if IS_AT_WORK.swap(true, Ordering::Relaxed) { return Some("already".into()) }
    IS_STOPPED.store(false, Ordering::Relaxed);
    let done = open_it().and_then(|()| if models().is_empty() { download(suited_to(crate::gpu::most_memory()), tell) } else { Ok(()) });
    IS_AT_WORK.store(false, Ordering::Relaxed);
    done.err()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn the_model_has_to_fit_in_the_graphics_card() {
        assert_eq!([0, 6_000_000_000, 12_000_000_000].map(|memory| suited_to(memory).name), ["qwen3:4b", "qwen3:4b", "qwen3:8b"]);
    }

    #[test]
    fn only_the_big_piece_counts() {
        let whole = 2_500_000_000;
        assert_eq!(read_news(r#"{"status":"pulling a","total":2400000000,"completed":600000000}"#, whole), News::Percent(25));
        assert_eq!(read_news(r#"{"status":"pulling b","total":1000,"completed":1000}"#, whole), News::Nothing);
        assert_eq!(read_news(r#"{"status":"success"}"#, whole), News::Done);
        assert_eq!(read_news(r#"{"error":"no space"}"#, whole), News::Failed("no space".into()));
        assert_eq!(read_news("HTTP/1.0 200 OK", whole), News::Nothing);
    }

    /// Says each piece after a wait that gives up, as a slow connection does, and then nothing more.
    struct Slow(Vec<&'static str>, bool);
    impl Read for Slow {
        fn read(&mut self, into: &mut [u8]) -> std::io::Result<usize> {
            self.1 = !self.1;
            if self.1 || self.0.is_empty() { std::thread::sleep(Duration::from_millis(5)); return Err(ErrorKind::TimedOut.into()) }
            let piece = self.0.remove(0).as_bytes();
            into[..piece.len()].copy_from_slice(piece);
            Ok(piece.len())
        }
    }

    #[test]
    fn stopping_is_noticed_while_nothing_comes() {
        let stop = AtomicBool::new(false);
        let mut answer = BufReader::new(Slow(vec!["one, in ", "two pieces\n"], false));
        assert_eq!(next_line(&mut answer, &stop), Ok(Some("one, in two pieces".into())));
        std::thread::scope(|scope| {
            scope.spawn(|| { std::thread::sleep(Duration::from_millis(100)); stop.store(true, Ordering::Relaxed) });
            let asked = Instant::now();
            assert_eq!(next_line(&mut answer, &stop), Err(STOPPED.into()));
            assert_eq!(wait_until(|| false, &stop), Err(STOPPED.into()));
            assert!(asked.elapsed() < Duration::from_secs(3));
        });
    }

    /// Asks for a model that this computer already has, so nothing is downloaded: `cargo test already_here -- --ignored`.
    #[test]
    #[ignore]
    fn a_model_already_here_is_ready_at_once() {
        assert_eq!(download(&SMALL, |_| {}), Ok(()));
        println!("{} MB on the card, {}", crate::gpu::most_memory() / 1_000_000, plan().model);
    }
}
