//! What the page asks of the voices Rick speaks with: to list, download, try, use and take away.

use super::speaker::Wanted;
use super::{folder, maker, Chosen, Maker, Voice, MAKERS, RESERVE};
use crate::rick::voice::{download, hold_while, Voice as Conversation};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

#[derive(serde::Serialize)]
pub struct Found { id: &'static str, megabytes: u64, is_here: bool, voices: Vec<Voice> }

fn is_here(app: &AppHandle, maker: &Maker) -> bool { maker.parts.is_empty() || folder(app, maker).is_some_and(|folder| download::is_whole(&folder, maker.parts)) }
fn note(why: &str) { crate::problem_log::note("rick speech", || why.into()) }

/// The one the user chose, or the reserve if it is not here or does not speak this language.
fn usable<'a>(app: &AppHandle, chosen: &'a Chosen, language: &str) -> (&'static Maker, PathBuf, std::borrow::Cow<'a, Chosen>) {
    let picked = maker(&chosen.maker).filter(|maker| is_here(app, maker) && !(maker.voices)(language).is_empty());
    let chosen = if picked.is_some() { std::borrow::Cow::Borrowed(chosen) } else { std::borrow::Cow::Owned(Chosen { maker: RESERVE.id.into(), voice: String::new() }) };
    let maker = picked.unwrap_or(RESERVE);
    (maker, folder(app, maker).unwrap_or_default(), chosen)
}
pub fn can_speak(app: &AppHandle, chosen: &Chosen, language: &str) -> bool { !(usable(app, chosen, language).0.voices)(language).is_empty() }

/// Opened with the microphone, so the first answer does not wait for it.
pub fn get_ready(app: &AppHandle, chosen: Chosen, language: String) {
    let app = app.clone();
    std::thread::spawn(move || {
        let (maker, folder, chosen) = usable(&app, &chosen, &language);
        let ready = app.state::<Conversation>().speaker.get_ready(&Wanted { maker, folder: &folder, chosen: &chosen, language: &language });
        if let Err(why) = ready { note(&why) }
    });
}

#[tauri::command(async)]
pub fn rick_speech(app: AppHandle, language: String) -> Vec<Found> {
    MAKERS.iter().map(|maker| Found { id: maker.id, megabytes: download::megabytes(maker.parts), is_here: is_here(&app, maker), voices: (maker.voices)(&language) }).collect()
}
/// Returns why it could not be downloaded, or nothing.
#[tauri::command]
pub async fn rick_speech_get(app: AppHandle, id: String) -> Option<String> {
    let Some(maker) = maker(&id) else { return Some("unknown".into()) };
    download::get(&app, maker.id, folder(&app, maker), maker.parts).await.inspect(|why| note(why))
}
#[tauri::command(async)]
pub fn rick_speech_remove(app: AppHandle, voice: State<Conversation>, id: String) -> bool {
    voice.speaker.close();
    maker(&id).filter(|maker| !maker.parts.is_empty()).and_then(|maker| folder(&app, maker)).is_some_and(|folder| download::remove(&folder))
}
/// Speaks with this voice and no other. Says whether it works on this computer.
#[tauri::command(async)]
pub fn rick_speech_try(app: AppHandle, voice: State<Conversation>, text: String, language: String, chosen: Chosen, speed: f32) -> bool {
    let Some(maker) = maker(&chosen.maker).filter(|maker| is_here(&app, maker)) else { return false };
    let folder = folder(&app, maker).unwrap_or_default();
    let tried = hold_while(&voice, false, || voice.speaker.say(&Wanted { maker, folder: &folder, chosen: &chosen, language: &language }, &text, speed));
    if !voice.is_open() { voice.speaker.close() }
    tried.inspect_err(|why| note(why)).is_ok_and(|began| began.is_some())
}
/// `interrupts` is when the user may talk over him. Speakers would make him hear himself.
fn may_interrupt(interrupts: &str) -> bool { interrupts == "always" || (interrupts == "headphones" && crate::sound_output::is_headphones()) }
/// Returns how many ms he took to begin.
#[tauri::command(async)]
pub fn rick_say(app: AppHandle, voice: State<Conversation>, text: String, language: String, chosen: Chosen, speed: f32, interrupts: String) -> Option<u64> {
    let (maker, folder, chosen) = usable(&app, &chosen, &language);
    let (began, why) = hold_while(&voice, may_interrupt(&interrupts), || voice.speaker.say_anyway(&Wanted { maker, folder: &folder, chosen: &chosen, language: &language }, &text, speed));
    if let Some(why) = why { note(&why) }
    began.map(|wait| wait.as_millis() as u64)
}
