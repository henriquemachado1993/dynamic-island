//! What the page asks of the voices Rick speaks with: to list, download, try, use and take away.

use super::speaker::Wanted;
use super::spoken::as_spoken;
use super::{folder, maker, Chosen, Maker, Pack, SoundsAs, Voice, MAKERS, RESERVE};
use crate::rick::voice::{download, hold_while, Voice as Conversation};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

#[derive(serde::Serialize)]
pub struct FoundPack { language: &'static str, megabytes: u64, is_here: bool }
/// `megabytes` is what any language needs, and each of the `packs` adds its own.
#[derive(serde::Serialize)]
pub struct Found { id: &'static str, megabytes: u64, is_here: bool, packs: Vec<FoundPack>, voices: Vec<Voice> }

fn is_here(app: &AppHandle, maker: &Maker, language: &str) -> bool { folder(app, maker).is_some_and(|folder| maker.is_here(&folder, language)) }
fn note(why: &str) { crate::problem_log::note("rick speech", || why.into()) }

/// The one the user chose, or the reserve if it is not here or does not speak this language.
fn usable<'a>(app: &AppHandle, chosen: &'a Chosen, language: &str) -> (&'static Maker, PathBuf, std::borrow::Cow<'a, Chosen>) {
    let picked = maker(&chosen.maker).filter(|maker| is_here(app, maker, language) && !(maker.voices)(language).is_empty());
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
    MAKERS.iter().map(|maker| {
        let packs: Vec<_> = maker.packs.iter().map(|pack| FoundPack { language: pack.language, megabytes: download::megabytes(pack.parts), is_here: is_here(&app, maker, pack.language) }).collect();
        let is_here = if packs.is_empty() { is_here(&app, maker, &language) } else { packs.iter().any(|pack| pack.is_here) };
        Found { id: maker.id, megabytes: download::megabytes(maker.parts), is_here, packs, voices: (maker.voices)(&language) }
    }).collect()
}
/// `languages` as "pt". Returns why it could not be downloaded, or nothing.
#[tauri::command]
pub async fn rick_speech_get(app: AppHandle, id: String, languages: Vec<String>) -> Option<String> {
    let Some(maker) = maker(&id) else { return Some("unknown".into()) };
    let parts: Vec<_> = maker.needs(&languages.iter().map(String::as_str).collect::<Vec<_>>()).collect();
    download::get(&app, maker.id, folder(&app, maker), parts).await.inspect(|why| note(why))
}
/// Without a `language`, or with the last one, everything of this maker goes.
#[tauri::command(async)]
pub fn rick_speech_remove(app: AppHandle, voice: State<Conversation>, id: String, language: Option<String>) -> bool {
    voice.speaker.close();
    let Some((maker, folder)) = maker(&id).filter(|maker| !maker.parts.is_empty()).and_then(|maker| Some((maker, folder(&app, maker)?))) else { return false };
    let pack = language.and_then(|language| maker.pack(&language));
    let stays = |other: &Pack| pack.is_some_and(|pack| pack.language != other.language) && maker.is_here(&folder, other.language);
    match pack { Some(pack) if maker.packs.iter().any(stays) => download::remove_parts(&folder, pack.parts), _ => download::remove(&folder) }
}
/// Speaks with this voice and no other. Says whether it works on this computer.
#[tauri::command(async)]
pub fn rick_speech_try(app: AppHandle, voice: State<Conversation>, text: String, language: String, chosen: Chosen, speed: f32, names: Vec<SoundsAs>) -> bool {
    let Some(maker) = maker(&chosen.maker).filter(|maker| is_here(&app, maker, &language)) else { return false };
    let folder = folder(&app, maker).unwrap_or_default();
    let tried = hold_while(&voice, false, || voice.speaker.say(&Wanted { maker, folder: &folder, chosen: &chosen, language: &language }, &as_spoken(&text, &language, &names), speed));
    if !voice.is_open() { voice.speaker.close() }
    tried.inspect_err(|why| note(why)).is_ok_and(|began| began.is_some())
}
/// `interrupts` is when the user may talk over him. Speakers would make him hear himself.
fn may_interrupt(interrupts: &str) -> bool { interrupts == "always" || (interrupts == "headphones" && crate::sound_output::is_headphones()) }
/// `names` are those the user taught him to say. Returns how many ms he took to begin, or nothing without a sound.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn rick_say(app: AppHandle, voice: State<Conversation>, text: String, language: String, chosen: Chosen, speed: f32, interrupts: String, names: Vec<SoundsAs>) -> Option<u64> {
    let text = as_spoken(&text, &language, &names);
    // Only a drawing, perhaps: a voice given nothing to say answers with an error.
    if text.is_empty() { return None }
    let (maker, folder, chosen) = usable(&app, &chosen, &language);
    let (began, why) = hold_while(&voice, may_interrupt(&interrupts), || voice.speaker.say_anyway(&Wanted { maker, folder: &folder, chosen: &chosen, language: &language }, &text, speed));
    if let Some(why) = why { note(&why) }
    began.map(|wait| wait.as_millis() as u64)
}
