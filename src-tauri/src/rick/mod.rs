//! Rick, the assistant of the island. The page says what the user asked and does each action when told to; what the AI
//! may do, and whether the user has to be asked, is decided here.

mod actions;
mod briefing;
mod catalog;
mod free;
pub mod connections;
mod gate;
mod joining;
pub mod minds;
mod page;
mod passwords;
mod recall;
pub mod request;
mod trial;
mod turn;
pub mod voice;

use actions::undo::Undos;
use briefing::briefing;
use catalog::More;
use connections::{Connection, Hub};
use free::{Free, Lasts, Left};
use gate::Mode;
use joining::Joining;
use minds::{Fail, Found, Stop};
use page::{Page, Tickets};
use request::{composed, order, rules, Choice, Request};
use serde_json::{json, Value};
use std::sync::{Mutex, MutexGuard, TryLockError};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use turn::Talk;

/// In the temporary folder, for the programs of the AIs that need a place.
pub const OWN_FOLDER: &str = "dynamic-island-rick";
/// The conversation is forgotten after this long without a request, and the program behind it ends.
const TALK_LASTS: Duration = Duration::from_secs(300);
const LOOKS_EVERY: Duration = Duration::from_millis(30);

struct Kept { talk: Talk, choice: Choice, used: Instant }

#[derive(Default)]
pub struct Rick {
    kept: Mutex<Option<Kept>>,
    /// Held for the whole request: one at a time.
    busy: Mutex<()>,
    stop: Mutex<Option<Stop>>,
    /// Of the AI and the systems that open before any request. Only the end of the island gives up on them.
    waking: Mutex<Option<Stop>>,
    tickets: Tickets,
    undos: Undos,
    joining: Joining,
    /// The other systems, open as long as the conversation is.
    hub: Hub,
    free: Free,
}

impl Rick {
    /// The page asks one thing at a time, so this waits only for an AI that is still opening. None when the user gave up
    /// meanwhile.
    fn wait_for_turn(&self, stop: &Stop) -> Option<MutexGuard<'_, ()>> {
        stop.without(|| loop {
            if stop.is_asked() { return None }
            match self.busy.try_lock() {
                Ok(turn) => return Some(turn),
                Err(TryLockError::Poisoned(turn)) => return Some(turn.into_inner()),
                Err(TryLockError::WouldBlock) => std::thread::sleep(LOOKS_EVERY),
            }
        })
    }
    /// From here on the user can give up, even before the turn of the request comes.
    fn begin(&self) -> Stop {
        let stop = Stop::default();
        *self.stop.lock().unwrap() = Some(stop.clone());
        stop
    }
    /// The systems are open only as long as a conversation is. One that failed is not kept, so nothing else would close them.
    /// Only for who has the turn, or a request going on would lose them.
    fn close_what_is_left(&self) {
        if self.kept.lock().unwrap().is_none() { self.hub.let_go() }
    }
    fn mode(&self, chosen: Mode) -> Mode {
        if self.free.is_on() { Mode::Free } else { chosen }
    }
}

#[derive(serde::Serialize)]
#[derive(Default)]
pub struct Told { say: String, language: String, more: More, changed: Vec<String>, by: String, refused: bool, fail: Option<Fail>, acted: bool, unheard: String }

/// The conversation still going with this AI, or a new one.
fn talk_with(rick: &Rick, choice: &Choice) -> Result<Talk, Fail> {
    let kept = rick.kept.lock().unwrap().take().filter(|kept| kept.choice == *choice && kept.used.elapsed() < TALK_LASTS);
    match kept {
        Some(kept) => Ok(kept.talk),
        None => (minds::maker(&choice.id).ok_or(Fail::Missing)?.open)(&choice.model, &rules()).map(Talk::new),
    }
}
fn keep(app: &AppHandle, talk: Talk, choice: &Choice) {
    let used = Instant::now();
    *app.state::<Rick>().kept.lock().unwrap() = Some(Kept { talk, choice: choice.clone(), used });
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(TALK_LASTS);
        let rick = app.state::<Rick>();
        let mut kept = rick.kept.lock().unwrap();
        if kept.as_ref().is_some_and(|kept| kept.used == used) { *kept = None; rick.hub.close() }
    });
}

fn answer(app: &AppHandle, rick: &Rick, request: &Request, stop: &Stop) -> Told {
    let is_local = |id: &str| minds::maker(id).is_some_and(|maker| maker.is_local);
    let broke = |fail, by: &str, acted| Told { by: by.into(), fail: Some(fail), acted, ..Told::default() };
    let mut last = broke(Fail::NoMind, "", false);
    rick.hub.ready(&request.connections, stop);
    rick.hub.hear_user(&request.text);
    for choice in order(&request.choices, request.may_leave, is_local) {
        let _ = app.emit("rick", json!({ "kind": "thinking", "details": choice.id }));
        let mut talk = match talk_with(rick, choice) { Ok(talk) => talk, Err(fail) => { last = broke(fail, &choice.id, false); continue } };
        // Given up while it opened. It stays open, for the next request.
        if stop.is_asked() { keep(app, talk, choice); return broke(Fail::Stopped, &choice.id, false) }
        let (is_here, mode) = (is_local(&choice.id), rick.mode(request.mode));
        let page = Page::new(app, &rick.tickets, &rick.undos, &rick.joining, &rick.hub, stop, is_here, mode);
        let message = talk.brief(briefing(&request.instructions, &rick.hub.told(is_here), is_here)) + &composed(request, is_here);
        talk.begins(&request.text);
        match talk.answer(&message, mode, &page, stop) {
            Ok(ending) => { keep(app, talk, choice); return Told { say: ending.say, language: ending.language, more: ending.more, by: choice.id.clone(), refused: ending.was_refused, ..Told::default() } }
            Err(broken) => {
                last = broke(broken.fail, &choice.id, broken.has_acted);
                // Only this request was given up, not what was said before it.
                if broken.fail == Fail::Stopped {
                    if talk.is_mind_lost() { talk.goes_on_with(Box::new(minds::Later::new(choice))) }
                    keep(app, talk, choice);
                    return last;
                }
                // Once something was done, another AI would do it again.
                if broken.has_acted || !broken.fail.is_out() { return last }
            }
        }
    }
    last
}

/// The island is closing: the program behind the conversation ends, and what it kept goes with it.
pub fn leave(app: &AppHandle) {
    let rick = app.state::<Rick>();
    for stop in [&rick.stop, &rick.waking] { if let Some(stop) = stop.lock().unwrap().as_ref() { stop.ask() } }
    *rick.kept.lock().unwrap() = None;
    rick.hub.close();
    voice::leave(&app.state::<voice::Voice>());
}

#[tauri::command(async)]
pub fn rick_ask(app: AppHandle, rick: State<Rick>, request: Request) -> Option<Told> {
    let stop = rick.begin();
    let Some(_one_at_a_time) = rick.wait_for_turn(&stop) else { return Some(Told { fail: Some(Fail::Stopped), ..Told::default() }) };
    rick.joining.open();
    let told = answer(&app, &rick, &request, &stop);
    let unheard = rick.joining.close();
    *rick.stop.lock().unwrap() = None;
    let changed = rick.hub.changed();
    rick.close_what_is_left();
    Some(Told { unheard, changed, ..told })
}

/// Opens the main AI while the user still types or speaks, because starting it is most of the wait. Nothing is sent to it.
#[tauri::command(async)]
pub fn rick_wake(app: AppHandle, rick: State<Rick>, choice: Choice, connections: Vec<Connection>) {
    let Ok(_one_at_a_time) = rick.busy.try_lock() else { return };
    let stop = Stop::default();
    *rick.waking.lock().unwrap() = Some(stop.clone());
    std::thread::scope(|scope| {
        scope.spawn(|| rick.hub.ready(&connections, &stop));
        if let Ok(talk) = talk_with(&rick, &choice) { keep(&app, talk, &choice) }
    });
    rick.close_what_is_left();
}

/// The user began to speak again, right after the request.
#[tauri::command]
pub fn rick_goes_on(rick: State<Rick>) { rick.joining.speaks() }
/// What was said then, or nothing if it was a noise. Says whether the request was still going.
#[tauri::command]
pub fn rick_join(rick: State<Rick>, words: String) -> bool { rick.joining.add(&words) }

#[tauri::command]
pub fn rick_reply(rick: State<Rick>, ticket: u64, value: Value) {
    rick.tickets.answer(ticket, value);
}

#[tauri::command]
pub fn rick_stop(rick: State<Rick>) {
    if let Some(stop) = rick.stop.lock().unwrap().as_ref() { stop.ask() }
}

/// Takes back something done to the computer. Says whether it worked.
#[tauri::command(async)]
pub fn rick_undo(rick: State<Rick>, number: u64) -> bool {
    rick.undos.take_back(number).inspect_err(|why| crate::problem_log::note("rick", || why.clone())).is_ok()
}

/// Turns on the mode without limits, for the time the user chose. Returns how much is left.
#[tauri::command]
pub fn rick_free_on(rick: State<Rick>, lasts: Lasts) -> Left {
    rick.free.turn_on(lasts);
    rick.free.left()
}
#[tauri::command]
pub fn rick_free_off(rick: State<Rick>) { rick.free.turn_off() }
#[tauri::command]
pub fn rick_free_left(rick: State<Rick>) -> Left { rick.free.left() }
/// The island opened.
pub fn start(app: &AppHandle) {
    if let Ok(folder) = app.path().app_local_data_dir() { 
        // The mode without questions of before allowed less, so whoever left it on accepts this one again.
        let _ = std::fs::remove_file(folder.join("rick-free.json"));
        app.state::<Rick>().free.restore(folder.join("rick-unlimited.json"));
    }
}

#[tauri::command(async)]
pub fn rick_minds() -> Vec<Found> {
    minds::found()
}

/// Which model Ollama would download here, and whether it would be slow.
#[tauri::command(async)]
pub fn rick_ollama_plan() -> minds::ollama_setup::Plan { minds::ollama_setup::plan() }
/// Opens Ollama and downloads the model when there is none. Returns why it is not ready, or nothing.
#[tauri::command(async)]
pub fn rick_ollama_prepare(app: AppHandle) -> Option<String> {
    minds::ollama_setup::prepare(|percent| { let _ = app.emit("rick-model", percent); }).inspect(|why| crate::problem_log::note("rick ollama", || why.clone()))
}
#[tauri::command]
pub fn rick_ollama_stop() { minds::ollama_setup::stop() }

/// Keeps the key of an AI, or forgets it when there is none. Says whether it worked. The key never comes back.
#[tauri::command(async)]
pub fn rick_key(rick: State<Rick>, id: String, key: Option<String>) -> bool {
    if !minds::maker(&id).is_some_and(|maker| maker.needs_key) { return false }
    // The conversation still open has the old one.
    *rick.kept.lock().unwrap() = None;
    if let Ok(_nobody_asks) = rick.busy.try_lock() { rick.close_what_is_left() }
    key.map_or_else(|| minds::key_vault::forget(&id), |key| minds::key_vault::keep(&id, &key))
}
/// For the uninstaller.
pub fn forget_keys() {
    for maker in minds::MAKERS.iter().filter(|maker| maker.needs_key) { minds::key_vault::forget(maker.id); }
    connections::forget_all();
}

#[tauri::command(async)]
pub fn rick_test(app: AppHandle, choice: Choice) -> trial::Trial {
    trial::try_out(&choice, &app.package_info().version.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn without_questions_wins_over_the_chosen_mode_until_it_is_off() {
        let rick = Rick::default();
        assert_eq!(rick.mode(Mode::Auto), Mode::Auto);
        rick.free.turn_on(Lasts::Quarter);
        assert_eq!(rick.mode(Mode::Auto), Mode::Free);
        rick.free.turn_off();
        assert_eq!(rick.mode(Mode::Manual), Mode::Manual);
    }

    #[test]
    fn a_request_waits_for_the_ai_that_is_still_opening() {
        let rick = Rick::default();
        std::thread::scope(|scope| {
            let opening = rick.busy.lock().unwrap();
            let request = scope.spawn(|| rick.wait_for_turn(&Stop::default()).is_some());
            std::thread::sleep(Duration::from_millis(60));
            assert!(!request.is_finished());
            drop(opening);
            assert!(request.join().unwrap());
        });
    }

    #[test]
    fn a_request_given_up_while_the_ai_opens_never_has_its_turn() {
        let rick = Rick::default();
        let _opening = rick.busy.lock().unwrap();
        let stop = rick.begin();
        std::thread::scope(|scope| {
            let request = scope.spawn(|| rick.wait_for_turn(&stop).is_none());
            rick.stop.lock().unwrap().as_ref().unwrap().ask();
            assert!(request.join().unwrap());
        });
    }

    #[test]
    fn the_systems_close_when_no_conversation_is_kept() {
        use connections::fake::{answer_as_old, serve};
        let place = format!("{}/mcp", serve(|asked, _| (200, answer_as_old(&asked.body))));
        let connection: Connection = serde_json::from_value(json!({ "id": format!("left-{}", std::process::id()), "name": "Bank", "way": "address", "place": place, "is_old": true, "uses": [{ "id": "echo", "mark": "m", "does": "see", "is_direct": true }] })).unwrap();
        let rick = Rick::default();
        let open = || { rick.hub.ready(std::slice::from_ref(&connection), &Stop::default()); assert!(rick.hub.told(false).contains("Bank")) };
        open();
        let talk = Talk::new(Box::new(minds::Later::new(&Choice { id: "none".into(), model: String::new() })));
        *rick.kept.lock().unwrap() = Some(Kept { talk, choice: Choice { id: "none".into(), model: String::new() }, used: Instant::now() });
        rick.close_what_is_left();
        assert!(rick.hub.told(false).contains("Bank"));
        *rick.kept.lock().unwrap() = None;
        rick.close_what_is_left();
        assert_eq!(rick.hub.told(false), "");
    }

    #[derive(serde::Deserialize)]
    struct Phrase { ask: String, language: String, first: Vec<String>, input: Value }
    const GROUPS: usize = 6;
    const A_WEDNESDAY: &str = "2026-12-23T15:00, Wednesday. Next days: Thursday 2026-12-24, Friday 2026-12-25, Saturday 2026-12-26, Sunday 2026-12-27, Monday 2026-12-28, Tuesday 2026-12-29, Wednesday 2026-12-30";

    /// What the AI does first with a phrase, when it is not what was expected.
    fn slip(mind: &mut dyn minds::Mind, told_before: &str, phrase: &Phrase) -> Option<String> {
        let request = request::framed(A_WEDNESDAY, "Português", "", &phrase.ask);
        let said = match mind.say(&(told_before.to_string() + &request), &Stop::default()) { Ok(said) => said, Err(fail) => return Some(format!("{fail:?}")) };
        let Ok(answer) = catalog::read_answer(&said) else { return Some(format!("refused: {said}")) };
        if answer.language != phrase.language { println!("answered in \"{}\": {} -> \"{}\"", answer.language, phrase.ask, answer.say) }
        let (name, input) = answer.wanted.first().map_or(("", Value::Null), |one| (one.action.name, one.input.clone()));
        let is_right = phrase.first.iter().any(|first| first == name) && phrase.input.as_object().into_iter().flatten().all(|(field, value)| input[field] == *value);
        (!is_right).then(|| format!("{name} {input} \"{}\"", answer.say))
    }

    /// Asks a real AI the phrases of phrases.json, so it takes part of the user's plan. RICK_MIND is "claude" or
    /// "ollama:qwen3:4b": `cargo test real_phrases -- --ignored --nocapture`.
    /// RICK_PHRASES is another file of phrases, such as those heard in a recording. RICK_INSTRUCTIONS are told first.
    #[test]
    #[ignore]
    fn real_phrases() {
        let named = std::env::var("RICK_MIND").unwrap_or("claude".into());
        let (id, model) = named.split_once(':').unwrap_or((&named, ""));
        let phrases: Vec<Phrase> = serde_json::from_str(&std::env::var("RICK_PHRASES").map_or_else(|_| include_str!("phrases.json").into(), |file| std::fs::read_to_string(file).unwrap())).unwrap();
        struct NoMind;
        impl minds::Mind for NoMind { fn say(&mut self, _: &str, _: &Stop) -> Result<Value, Fail> { Err(Fail::Offline) } }
        let told_first = Talk::new(Box::new(NoMind)).brief(briefing(&briefing::Instructions { text: std::env::var("RICK_INSTRUCTIONS").unwrap_or_default(), ..Default::default() }, "", false));
        let started = Instant::now();
        let ask_all = |group: &[Phrase]| {
            let mut mind = (minds::maker(id).unwrap().open)(model, &rules()).unwrap();
            let mut instructions = told_first.as_str();
            group.iter().filter_map(|phrase| Some(format!("{} -> {}", phrase.ask, slip(mind.as_mut(), std::mem::take(&mut instructions), phrase)?))).collect::<Vec<_>>()
        };
        let groups = phrases.chunks(phrases.len().div_ceil(GROUPS));
        // The graphics card answers one at a time, as it does for the user.
        let slips: Vec<_> = if minds::maker(id).unwrap().is_local { groups.flat_map(ask_all).collect() } else {
            std::thread::scope(|scope| groups.map(|group| scope.spawn(move || ask_all(group))).collect::<Vec<_>>().into_iter().flat_map(|group| group.join().unwrap()).collect())
        };
        println!("{named}: {} of {} right in {:?}\n{}", phrases.len() - slips.len(), phrases.len(), started.elapsed(), slips.join("\n"));
        assert!(slips.len() * 10 <= phrases.len(), "less than 90% right");
    }
}
