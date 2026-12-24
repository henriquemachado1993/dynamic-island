//! Talking to Rick. The sound never leaves this computer: a program apart writes it down (`ears.rs`), the page treats
//! the text as if it had been typed, and the voices of Windows read the answer.

pub mod ears;
mod engine;
mod pace;
mod parts;
mod sentence_end;
mod spectrum;
mod speaker;
mod utterance;

use ears::{EARS_FLAG, GO_ON, HOLD};
use serde_json::{json, Value};
use speaker::Speaker;
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

const LEAST_MINUTES: u64 = 1;
const MOST_MINUTES: u64 = 5;
const ENDS_WITHIN: Duration = Duration::from_secs(2);

/// Dropping it closes the microphone.
struct Ears { program: Child, orders: Option<ChildStdin> }
impl Drop for Ears {
    fn drop(&mut self) {
        self.orders = None;
        let asked = Instant::now();
        while asked.elapsed() < ENDS_WITHIN && matches!(self.program.try_wait(), Ok(None)) { std::thread::sleep(Duration::from_millis(20)) }
        let _ = self.program.kill();
        let _ = self.program.wait();
    }
}
#[derive(Default)]
pub struct Voice { ears: Mutex<Option<Ears>>, speaker: Speaker }

fn open_ears(app: &AppHandle, seconds: u64, pace: &str) -> Option<Ears> {
    let folder = parts::folder(app).filter(|folder| parts::is_here(folder))?;
    let mut command = Command::new(std::env::current_exe().ok()?);
    command.arg(EARS_FLAG).arg(folder).arg(seconds.to_string()).arg(pace).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
    let mut program = command.spawn().ok()?;
    let (orders, told) = (program.stdin.take(), program.stdout.take()?);
    let (app, id) = (app.clone(), program.id());
    std::thread::spawn(move || {
        for line in BufReader::new(told).lines().map_while(Result::ok) {
            if let Ok(line) = serde_json::from_str::<Value>(&line) { let _ = app.emit("rick-voice", line); }
        }
        // It ended by itself, or the user closed it and another may already be open.
        let mut ears = app.state::<Voice>().ears.lock().unwrap().take_if(|ears| ears.program.id() == id);
        drop(ears.take());
        let _ = app.emit("rick-voice", json!({ "kind": "closed" }));
    });
    Some(Ears { program, orders })
}

/// The island is closing.
pub fn leave(voice: &Voice) {
    voice.speaker.be_quiet();
    drop(voice.ears.lock().unwrap().take());
}

/// For the uninstaller, which knows nothing of these files.
pub fn clean_up(identifier: &str) {
    if let Some(data) = std::env::var_os("LOCALAPPDATA").filter(|_| !identifier.is_empty()) { parts::remove(&std::path::Path::new(&data).join(identifier).join("voice")); }
}

#[derive(serde::Serialize)]
pub struct VoiceState { is_here: bool, can_speak: bool, megabytes: u64 }

/// `language` as Windows writes it: "pt-BR".
#[tauri::command(async)]
pub fn rick_voice(app: AppHandle, language: String) -> VoiceState {
    VoiceState { is_here: parts::folder(&app).is_some_and(|folder| parts::is_here(&folder)), can_speak: speaker::has_voice(&language), megabytes: parts::size() / 1_000_000 }
}
/// Returns why it could not be downloaded, or nothing.
#[tauri::command]
pub async fn rick_voice_get(app: AppHandle) -> Option<String> {
    parts::get(&app).await.inspect(|why| crate::problem_log::note("rick voice", || why.clone()))
}
#[tauri::command]
pub fn rick_voice_stop_getting() { parts::stop() }
#[tauri::command(async)]
pub fn rick_voice_remove(app: AppHandle, voice: State<Voice>) -> bool {
    drop(voice.ears.lock().unwrap().take());
    parts::folder(&app).is_some_and(|folder| parts::remove(&folder))
}

/// Opens the models without the microphone, only to tell the page whether they work here and how long they take.
#[tauri::command(async)]
pub fn rick_voice_try(app: AppHandle, voice: State<Voice>) {
    let mut ears = voice.ears.lock().unwrap();
    if ears.is_none() { *ears = open_ears(&app, 0, "") }
}
/// What a newer version added to the voice comes by itself, from the same place, and serves from the next talk on.
fn complete(app: &AppHandle) {
    if parts::folder(app).is_none_or(|folder| !parts::is_here(&folder) || parts::is_whole(&folder)) { return }
    let app = app.clone();
    tauri::async_runtime::spawn(async move { rick_voice_get(app).await });
}
/// Opens the microphone. It closes by itself after these minutes without anyone speaking.
#[tauri::command(async)]
pub fn rick_listen(app: AppHandle, voice: State<Voice>, minutes: u64, pace: String) -> bool {
    complete(&app);
    let mut ears = voice.ears.lock().unwrap();
    if ears.is_none() { *ears = open_ears(&app, minutes.clamp(LEAST_MINUTES, MOST_MINUTES) * 60, &pace) }
    ears.is_some()
}
#[tauri::command(async)]
pub fn rick_deaf(voice: State<Voice>) {
    let ears = voice.ears.lock().unwrap().take();
    drop(ears);
}
fn order(voice: &Voice, order: &str) {
    if let Some(orders) = voice.ears.lock().unwrap().as_mut().and_then(|ears| ears.orders.as_mut()) { let _ = writeln!(orders, "{order}").and_then(|()| orders.flush()); }
}
/// He does not listen to himself, and listens again when he ends. Returns how many ms he took to begin.
#[tauri::command(async)]
pub fn rick_say(voice: State<Voice>, text: String, language: String) -> Option<u64> {
    order(&voice, HOLD);
    let began = voice.speaker.say(&text, &language).unwrap_or_else(|error| { crate::problem_log::note("rick voice", || error.message()); None });
    order(&voice, GO_ON);
    began.map(|wait| wait.as_millis() as u64)
}
/// Where Windows adds a voice in another language.
#[tauri::command]
pub fn open_voices() { crate::shell::open_settings("speech") }
#[tauri::command]
pub fn rick_cue(what: String) { speaker::cue(&what) }
#[tauri::command]
pub fn rick_quiet(voice: State<Voice>) { voice.speaker.be_quiet() }
