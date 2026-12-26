//! What the page asks: which models there are, to download and take away one, and what a request seems to be.

use super::head::Guess;
use super::program::Program;
use super::{folder, is_here, make, model, MODELS, WHOLE};
use crate::rick::voice::download;
use std::sync::Mutex;
use tauri::{AppHandle, State};

/// The one that is open.
#[derive(Default)]
pub struct Hunch(Mutex<Option<Program>>);

#[derive(serde::Serialize)]
pub struct Found { id: &'static str, megabytes: u64, stays: u64, is_here: bool }

fn note(why: &str) { crate::problem_log::note("rick hunch", || why.into()) }

#[tauri::command(async)]
pub fn rick_hunch_models(app: AppHandle) -> Vec<Found> {
    MODELS.iter().map(|model| Found { id: model.id, megabytes: download::megabytes(model.parts), stays: model.stays, is_here: folder(&app, model).is_some_and(|folder| is_here(&folder)) }).collect()
}
/// Returns why it could not be downloaded, or nothing.
#[tauri::command]
pub async fn rick_hunch_get(app: AppHandle, id: String) -> Option<String> {
    let Some(model) = model(&id) else { return Some("unknown".into()) };
    let Some(folder) = folder(&app, model) else { return Some("nowhere to keep it".into()) };
    let why = match download::get(&app, &format!("hunch-{id}"), Some(folder.join(WHOLE)), model.parts).await {
        None => tauri::async_runtime::spawn_blocking({ let folder = folder.clone(); move || make(&folder, model) }).await.map_err(|error| error.to_string()).and_then(|made| made).err(),
        why => why,
    };
    // Half of it would only take room on the disk.
    if why.is_some() { download::remove(&folder); }
    why.inspect(|why| note(why))
}
#[tauri::command(async)]
pub fn rick_hunch_remove(app: AppHandle, hunch: State<Hunch>, id: String) -> bool {
    *hunch.0.lock().unwrap() = None;
    model(&id).and_then(|model| folder(&app, model)).is_some_and(|folder| download::remove(&folder))
}

/// Opened before it is needed, because that takes a moment. Says whether it works on this computer.
#[tauri::command(async)]
pub fn rick_hunch_open(app: AppHandle, hunch: State<Hunch>, id: String) -> bool {
    let mut open = hunch.0.lock().unwrap();
    // One that ended by itself, after a while with nothing to do, is opened again.
    if open.as_mut().is_some_and(|program| program.id == id && program.guess("ok").is_ok()) { return true }
    *open = None;
    let Some((model, folder)) = model(&id).and_then(|model| Some((model, folder(&app, model)?))).filter(|(_, folder)| is_here(folder)) else { return false };
    match Program::open(&folder, model) { Ok(program) => { *open = Some(program); true } Err(why) => { note(&why); false } }
}
#[tauri::command(async)]
pub fn rick_hunch_close(hunch: State<Hunch>) { *hunch.0.lock().unwrap() = None }

/// Nothing while it still opens: nobody waits for it, and the request goes on to the AI.
#[tauri::command(async)]
pub fn rick_hunch(hunch: State<Hunch>, text: String) -> Option<Guess> {
    let mut open = hunch.0.try_lock().ok()?;
    let guess = open.as_mut()?.guess(&text);
    if let Err(why) = &guess { note(why); *open = None }
    guess.ok().flatten()
}
