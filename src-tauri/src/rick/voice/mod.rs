//! Talking to Rick. The sound never leaves this computer: a program apart writes it down (`ears.rs`), the page treats
//! the text as if it had been typed, and the voice the user chose reads the answer (`speech/`).

mod cue;
pub mod download;
pub mod ears;
mod engine;
mod pace;
mod parts;
mod sentence_end;
mod spectrum;
pub mod speech;
mod utterance;
pub mod windows_model;

use crate::footprint::roles::{self, Role};
use ears::{ANSWERED, ASKED, DEAF_FOR, EARS_FLAG, GO_ON, HOLD, OVER};
use serde_json::{json, Value};
use speech::{Chosen, Speaker};
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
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
pub struct Voice { ears: Mutex<Option<Ears>>, speaker: Speaker, is_asking: AtomicBool }
impl Voice {
    fn is_open(&self) -> bool { self.ears.lock().unwrap().is_some() }
    /// The microphone closes, and the voice goes with it unless he was called again meanwhile.
    fn stop_hearing(&self) {
        let ears = self.ears.lock().unwrap().take();
        drop(ears);
        if !self.is_open() { self.speaker.close() }
    }
}
/// None when the user closed it, which the page already knows: another may be open by now, and is not to be taken for closed.
fn ended_by_itself(ears: &Mutex<Option<Ears>>, id: u32) -> Option<Ears> {
    ears.lock().unwrap().take_if(|ears| ears.program.id() == id)
}

fn open_ears(app: &AppHandle, seconds: u64, pace: &str) -> Option<Ears> {
    let folder = parts::folder(app).filter(|folder| parts::is_here(folder))?;
    let mut command = Command::new(std::env::current_exe().ok()?);
    command.arg(EARS_FLAG).arg(folder).arg(seconds.to_string()).arg(pace).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
    let mut program = command.spawn().ok()?;
    roles::note(program.id(), Role::Hearing, "");
    let (orders, told) = (program.stdin.take(), program.stdout.take()?);
    let (app, id) = (app.clone(), program.id());
    std::thread::spawn(move || {
        for line in BufReader::new(told).lines().map_while(Result::ok) {
            if let Ok(line) = serde_json::from_str::<Value>(&line) { let _ = app.emit("rick-voice", line); }
        }
        let Some(ears) = ended_by_itself(&app.state::<Voice>().ears, id) else { return };
        drop(ears);
        app.state::<Voice>().speaker.close();
        let _ = app.emit("rick-voice", json!({ "kind": "closed" }));
    });
    Some(Ears { program, orders })
}

/// The island is closing.
pub fn leave(voice: &Voice) {
    voice.speaker.close();
    drop(voice.ears.lock().unwrap().take());
}

/// For the uninstaller, which knows nothing of these files.
pub fn clean_up(identifier: &str) {
    if let Some(data) = std::env::var_os("LOCALAPPDATA").filter(|_| !identifier.is_empty()) { let data = std::path::Path::new(&data).join(identifier); download::remove(&data.join("voice")); download::remove(&speech::root(&data)); }
}

#[derive(serde::Serialize)]
pub struct VoiceState { is_here: bool, speaks: Vec<String>, has_headphones: bool, megabytes: u64 }

/// `languages` as Windows writes them: "pt-BR". Those he can speak come back.
#[tauri::command(async)]
pub fn rick_voice(app: AppHandle, languages: Vec<String>, chosen: Chosen) -> VoiceState {
    let speaks = languages.into_iter().filter(|language| speech::commands::can_speak(&app, &chosen, language)).collect();
    VoiceState { is_here: parts::folder(&app).is_some_and(|folder| parts::is_here(&folder)), speaks, has_headphones: crate::sound_output::is_headphones(), megabytes: download::megabytes(parts::PARTS) }
}
/// Returns why it could not be downloaded, or nothing.
#[tauri::command]
pub async fn rick_voice_get(app: AppHandle) -> Option<String> {
    download::get(&app, "hearing", parts::folder(&app), parts::PARTS).await.inspect(|why| crate::problem_log::note("rick voice", || why.clone()))
}
#[tauri::command]
pub fn rick_voice_stop_getting() { download::stop() }
#[tauri::command(async)]
pub fn rick_voice_remove(app: AppHandle, voice: State<Voice>) -> bool {
    voice.stop_hearing();
    parts::folder(&app).is_some_and(|folder| download::remove(&folder))
}

/// Opens the models without the microphone, only to tell the page whether they work here and how long they take.
#[tauri::command(async)]
pub fn rick_voice_try(app: AppHandle, voice: State<Voice>) {
    let mut ears = voice.ears.lock().unwrap();
    if ears.is_none() { *ears = open_ears(&app, 0, "") }
}
/// What a newer version added to the voice comes by itself, from the same place, and serves from the next talk on.
fn complete(app: &AppHandle) {
    if parts::folder(app).is_none_or(|folder| !parts::lacks_something(&folder)) { return }
    let app = app.clone();
    tauri::async_runtime::spawn(async move { rick_voice_get(app).await });
}
/// Opens the microphone, and the voice that will answer. It closes by itself after these minutes without anyone speaking.
#[tauri::command(async)]
pub fn rick_listen(app: AppHandle, voice: State<Voice>, minutes: u64, pace: String, language: String, chosen: Chosen) -> bool {
    complete(&app);
    let mut ears = voice.ears.lock().unwrap();
    if ears.is_none() { *ears = open_ears(&app, minutes.clamp(LEAST_MINUTES, MOST_MINUTES) * 60, &pace) }
    drop(ears);
    // It may have been opened just to answer him.
    if voice.is_asking.load(Ordering::Relaxed) { order(&voice, ASKED) }
    let ears = voice.ears.lock().unwrap();
    if ears.is_some() { speech::commands::get_ready(&app, chosen, language) }
    ears.is_some()
}
#[tauri::command(async)]
pub fn rick_deaf(voice: State<Voice>) { voice.stop_hearing() }
fn order(voice: &Voice, order: &str) {
    if let Some(orders) = voice.ears.lock().unwrap().as_mut().and_then(|ears| ears.orders.as_mut()) { let _ = writeln!(orders, "{order}").and_then(|()| orders.flush()); }
}
/// He does not listen to himself, unless he may be interrupted, and listens as always when he ends.
fn hold_while<T>(voice: &Voice, may_interrupt: bool, speaks: impl FnOnce() -> T) -> T {
    order(voice, if may_interrupt { OVER } else { HOLD });
    let spoke = speaks();
    order(voice, GO_ON);
    spoke
}
/// The microphone does not close with a question waiting. `ask` gives up by itself, so this ends too.
pub fn hear_while_asking<T>(app: &AppHandle, ask: impl FnOnce() -> T) -> T {
    let voice = app.state::<Voice>();
    voice.is_asking.store(true, Ordering::Relaxed);
    order(&voice, ASKED);
    let answer = ask();
    voice.is_asking.store(false, Ordering::Relaxed);
    order(&voice, ANSWERED);
    answer
}
/// Where Windows adds a voice in another language.
#[tauri::command]
pub fn open_voices() { crate::shell::open_settings("speech") }
/// `set` is the one the user chose. The microphone hears it too, and does not listen while it could be taken for a voice.
#[tauri::command(async)]
pub fn rick_cue(voice: State<Voice>, set: String, what: String) {
    let Some(cue) = cue::Cue::of(&set, &what) else { return };
    if let Some(time) = cue.deaf_for() { order(&voice, &format!("{DEAF_FOR}{}", time.as_millis())) }
    cue.play();
}
#[tauri::command]
pub fn rick_quiet(voice: State<Voice>) { voice.speaker.be_quiet() }
/// Someone speaks over him. What they say decides whether he goes on.
#[tauri::command]
pub fn rick_pause(voice: State<Voice>, paused: bool) { voice.speaker.pause(paused) }

#[cfg(test)]
mod tests {
    use super::*;

    fn ears() -> Ears { Ears { program: Command::new("cmd").args(["/d", "/c", "exit"]).creation_flags(CREATE_NO_WINDOW.0).spawn().unwrap(), orders: None } }

    #[test]
    fn the_end_of_a_closed_microphone_is_not_taken_for_the_end_of_the_next_one() {
        let (before, now) = (ears(), ears());
        let (old, new) = (before.program.id(), now.program.id());
        let open = Mutex::new(Some(now));
        assert!(ended_by_itself(&open, old).is_none());
        assert!(open.lock().unwrap().is_some());
        assert!(ended_by_itself(&open, new).is_some());
        assert!(open.lock().unwrap().is_none());
    }
}
