//! What the page asks about the connections. A key goes in and never comes back.

use super::uses::{uses_of, Does, Use};
use super::vault::{self, Access};
use super::{hub, sign_in, Connection, Trouble};
use crate::rick::minds::Stop;
use crate::rick::Rick;
use serde_json::Map;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::State;

const SIGNS_IN_WITHIN: Duration = Duration::from_secs(300);

/// `fail` is the name of the trouble, and `words` what the system said about it.
#[derive(Default, serde::Serialize)]
pub struct Looked { fail: Option<&'static str>, words: String, name: String, is_old: bool, uses: Vec<Use>, took: u64 }
impl From<Trouble> for Looked {
    fn from(trouble: Trouble) -> Self { Looked { fail: Some(trouble.name()), words: trouble.words().into(), ..Looked::default() } }
}

/// The one waiting for the browser.
#[derive(Default)]
pub struct SigningIn(Mutex<Option<Stop>>);

/// Connects and reads what it can do, without doing any of it.
#[tauri::command(async)]
pub fn rick_connection_look(rick: State<Rick>, connection: Connection) -> Looked {
    let started = Instant::now();
    match hub::open(&connection, &Stop::default()) {
        Ok(opened) => { rick.hub.is_back(&connection.id); Looked { name: opened.greeting.name, is_old: opened.session.is_old, uses: opened.tools.iter().flat_map(uses_of).collect(), took: started.elapsed().as_millis() as u64, ..Looked::default() } }
        Err(trouble) => trouble.into(),
    }
}

/// Calls one that only reads and needs nothing, for the user to see whether it works. What it brought is not kept.
#[tauri::command(async)]
pub fn rick_connection_try(connection: Connection, named: String) -> Looked {
    let stop = Stop::default();
    let tried = hub::open(&connection, &stop).and_then(|mut opened| {
        let one = opened.tools.iter().flat_map(uses_of).find(|one| one.id == named && one.does == Does::See).ok_or(Trouble::Wrong(String::new()))?;
        let started = Instant::now();
        opened.session.call(&one.tool, &one.schema, &Map::new(), &stop)?;
        Ok(started.elapsed().as_millis() as u64)
    });
    match tried { Ok(took) => Looked { took, ..Looked::default() }, Err(trouble) => trouble.into() }
}

/// Keeps what opens a connection, or forgets it. Says whether it worked.
#[tauri::command(async)]
pub fn rick_connection_key(rick: State<Rick>, id: String, access: Option<Access>) -> bool {
    rick.hub.close();
    match access {
        Some(access) if access.headers.is_empty() && access.variables.is_empty() => vault::forget(&id),
        // Only the browser gives a sign-in.
        Some(access) => vault::keep(&id, &Access { signed_in: None, ..access }),
        None => vault::forget(&id),
    }
}

/// What was tried under another id worked, and takes the place of what opened this connection before.
#[tauri::command(async)]
pub fn rick_connection_move(rick: State<Rick>, from: String, to: String) -> bool {
    rick.hub.close();
    vault::take_place(&from, &to)
}

/// `words`: what the page in the browser says once it is done.
#[tauri::command(async)]
pub fn rick_connection_sign_in(rick: State<Rick>, signing: State<SigningIn>, connection: Connection, words: String) -> Looked {
    rick.hub.close();
    let stop = Stop::lasting(SIGNS_IN_WITHIN);
    if let Some(before) = signing.0.lock().unwrap().replace(stop.clone()) { before.ask() }
    let done = sign_in::sign_in(&connection, &words, crate::shell::open_site, &stop);
    done.map_or_else(Looked::from, |()| Looked::default())
}
#[tauri::command]
pub fn rick_connection_stop(signing: State<SigningIn>) {
    if let Some(stop) = signing.0.lock().unwrap().take() { stop.ask() }
}
