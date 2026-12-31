//! Rick, the assistant of the island. The page says what the user asked and does each action when told to; what the AI
//! may do, and whether the user has to be asked, is decided here.

pub mod actions;
pub mod always;
pub mod at_once;
mod briefing;
mod catalog;
mod free;
pub mod connections;
mod conversation;
#[cfg(test)]
mod fake;
mod gate;
pub mod hunch;
mod joining;
mod memories;
pub mod minds;
mod page;
mod past;
mod passwords;
pub mod request;
mod resting;
mod round;
pub mod sight;
mod this_computer;
mod taught;
mod trial;
mod turn;
pub mod voice;

use actions::undo::Undos;
use always::{Always, Rule};
use briefing::{briefing, KEEPS_NOTHING};
use catalog::More;
use connections::{Connection, Hub};
use conversation::{Conversation, Reach};
use free::{Free, Lasts, Left};
use gate::Mode;
use joining::Joining;
use memories::Learned;
use minds::{Fail, Found, Mind, Stop};
use page::{Before, OfTheUser, Page, Tickets};
use past::{Keeps, Past, Said};
use request::{order, rules, Choice, Request};
use resting::{Gone, Resting};
use round::{hand_round, without_outside, Around, Handed, Open};
use serde_json::{json, Value};
use std::sync::{Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use turn::{Broken, Ending, Talk};

/// In the temporary folder, for the programs of the AIs that need a place.
pub const OWN_FOLDER: &str = "dynamic-island-rick";
/// The program of the AI ends after this long without a request, and so do the systems. The conversation goes on without them.
const STAYS_OPEN: Duration = Duration::from_secs(300);
const LOOKS_EVERY: Duration = Duration::from_millis(30);

#[derive(Default)]
pub struct Rick {
    kept: Mutex<Option<Open>>,
    /// Only for who has the turn.
    conversation: Mutex<Conversation>,
    resting: Resting,
    past: Past,
    /// Held for the whole request: one at a time.
    busy: Mutex<()>,
    stop: Mutex<Option<Stop>>,
    /// Of the AI and the systems that open before any request. Only the end of the island gives up on them.
    waking: Mutex<Option<Stop>>,
    tickets: Tickets,
    undos: Undos,
    joining: Joining,
    /// The other systems, open as long as an AI is.
    hub: Hub,
    free: Free,
    always: Always,
    last_look: sight::LastLook,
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
    /// The systems are open only as long as an AI is. One that failed is not kept, so nothing else would close them.
    /// Only for who has the turn, or a request going on would lose them.
    fn close_what_is_left(&self) {
        if self.kept.lock().unwrap().is_none() { self.hub.let_go() }
    }
    fn conversation(&self) -> MutexGuard<'_, Conversation> { self.conversation.lock().unwrap_or_else(PoisonError::into_inner) }
    /// What was said is forgotten, and an AI that heard some of it closes.
    fn forgets_talk(&self) {
        *self.conversation() = Conversation::default();
        self.closes_who_heard();
    }
    fn closes_who_heard(&self) {
        let mut kept = self.kept.lock().unwrap();
        if let Some(open) = kept.take_if(|open| !open.talk.is_new()) { open.let_go() }
        drop(kept);
        self.close_what_is_left();
    }
    fn computer(&self, past: Keeps) -> Vec<this_computer::Fact> { this_computer::facts(&this_computer::opened_programs(self.past.done(past).into_iter())) }
    fn mode(&self, chosen: Mode) -> Mode {
        if self.free.is_on() { Mode::Free } else { chosen }
    }
}

#[derive(serde::Serialize)]
#[derive(Default)]
pub struct Told { say: String, language: String, more: More, changed: Vec<String>, by: String, refused: bool, fail: Option<Fail>, acted: bool, unheard: String, instead_of: Option<Gone>, learned: Vec<Learned>, is_only_here: bool, is_asleep: bool }

fn open_mind(choice: &Choice) -> Result<Box<dyn Mind>, Fail> { (minds::maker(&choice.id).ok_or(Fail::Missing)?.open)(&choice.model, &rules()) }
fn is_local(id: &str) -> bool { minds::maker(id).is_some_and(|maker| maker.is_local) }

fn keep(app: &AppHandle, open: Open) {
    let used = open.used;
    *app.state::<Rick>().kept.lock().unwrap() = Some(open);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(STAYS_OPEN);
        let rick = app.state::<Rick>();
        let mut kept = rick.kept.lock().unwrap();
        if kept.as_ref().is_some_and(|kept| kept.used == used) { *kept = None; rick.hub.close() }
    });
}

/// A request in the island that is open.
struct Asked<'a> { app: &'a AppHandle, rick: &'a Rick, request: &'a Request, stop: &'a Stop }
impl Around for Asked<'_> {
    fn is_here(&self, id: &str) -> bool { is_local(id) }
    fn opens(&self, choice: &Choice) -> Result<Box<dyn Mind>, Fail> { open_mind(choice) }
    fn thinks(&self, id: &str) { let _ = self.app.emit("rick", json!({ "kind": "thinking", "details": id })); }
    fn briefing(&self, is_here: bool) -> String { (if self.request.learns { "" } else { KEEPS_NOTHING }).to_string() + &briefing(&self.request.instructions, &self.rick.hub.told(is_here), is_here) }
    fn has_only_here(&self) -> bool { self.request.has_only_here() || self.rick.hub.has_only_here() }
    fn past_reach(&self) -> Reach { self.rick.past.reach(self.request.past) }
    fn opening(&self, allowed: Reach, is_here: bool, before: Option<u64>) -> String {
        let computer = if self.request.knows_pc { this_computer::told(&self.rick.computer(self.request.past)) } else { String::new() };
        computer + &self.rick.past.told(self.request.past, allowed, is_here, before)
    }
    fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, is_here: bool) -> Result<Ending, Broken> {
        let (rick, mode) = (self.rick, self.rick.mode(self.request.mode));
        let page = Page::new(self.app, &rick.tickets, &rick.undos, &rick.joining, &rick.hub, Before { past: &rick.past, keeps: self.request.past, allowed: talk.allowed() }, self.stop, is_here, mode, OfTheUser { always: &rick.always, taught: &self.request.opens, sees: self.request.sees, last_look: &rick.last_look });
        talk.answer(conversation, message, mode, &page, self.stop)
    }
}

fn answer(app: &AppHandle, rick: &Rick, request: &Request, stop: &Stop) -> Told {
    rick.hub.ready(&request.connections, stop);
    rick.hub.hear_user(&request.text);
    let kept = rick.kept.lock().unwrap().take();
    let mut conversation = rick.conversation();
    let Handed { by, result, instead_of, open } = hand_round(&Asked { app, rick, request, stop }, kept, &rick.resting, &mut conversation, request, stop);
    rick.past.add(&conversation.take_fresh(), request.past);
    drop(conversation);
    // It opens again as soon as the user is about to ask something.
    let is_asleep = open.as_ref().is_none_or(|open| open.talk.is_new());
    if let Some(open) = open { keep(app, open) }
    match result {
        Ok(ending) => Told { is_asleep, say: ending.say, language: ending.language, more: ending.more, by, refused: ending.was_refused, instead_of, is_only_here: ending.is_only_here, learned: if request.learns { ending.learned } else { vec![] }, ..Told::default() },
        Err(broken) => Told { is_asleep, by, fail: Some(broken.fail), acted: broken.has_acted, ..Told::default() },
    }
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

/// Opens the AI that will answer while the user still types or speaks, because starting it is most of the wait. Nothing
/// is sent to it.
#[tauri::command(async)]
pub fn rick_wake(app: AppHandle, rick: State<Rick>, choices: Vec<Choice>, may_leave: bool, connections: Vec<Connection>) {
    let Ok(_one_at_a_time) = rick.busy.try_lock() else { return };
    let stop = Stop::default();
    *rick.waking.lock().unwrap() = Some(stop.clone());
    std::thread::scope(|scope| {
        scope.spawn(|| rick.hub.ready(&connections, &stop));
        let usable = order(&choices, may_leave, is_local);
        let Some(choice) = rick.resting.awake(&choices, &usable).first().copied() else { return };
        let kept = {
            let mut kept = rick.kept.lock().unwrap();
            let left = without_outside(kept.take(), &rick.conversation());
            *kept = left;
            kept.take_if(|kept| kept.choice == *choice)
        };
        // Another one still in use stays until this one answers, or it would close for one that is out.
        if kept.is_none() && rick.kept.lock().unwrap().as_ref().is_some_and(|other| usable.contains(&&other.choice)) { return }
        let talk = kept.map(|kept| Ok(kept.talk)).unwrap_or_else(|| open_mind(choice).map(|mind| Talk::new(mind, is_local(&choice.id))));
        match talk { Ok(mut talk) => { talk.wakes(); keep(&app, Open::new(talk, choice)) } Err(fail) => rick.resting.rests(choice, fail) }
    });
    rick.close_what_is_left();
}

/// The user began to speak again, right after the request.
#[tauri::command]
pub fn rick_goes_on(rick: State<Rick>) { rick.joining.speaks() }
/// What was said then, or nothing if it was a noise. Says whether the request was still going.
#[tauri::command]
pub fn rick_join(rick: State<Rick>, words: String) -> bool { rick.joining.add(&words) }

/// Something the island did by itself, as the user wrote or said it.
#[derive(serde::Deserialize)]
pub struct Order { words: String, now: String, name: String, input: Value, main: Choice, #[serde(default)] past: Keeps }
/// It waits for the next request to be told to an AI.
#[tauri::command(async)]
pub fn rick_tell_order(rick: State<Rick>, order: Order) {
    let reach = if is_local(&order.main.id) { Reach::WithLeave } else { Reach::Anywhere };
    let mut conversation = rick.conversation();
    conversation.takes_order(&order.words, request::hour(&order.now), reach, &order.name, &order.input);
    rick.past.add(&conversation.take_fresh(), order.past);
}

/// Whether a text has what looks like a password.
#[tauri::command]
pub fn rick_is_secret(text: String) -> bool { actions::tells_a_secret(&text) }

/// Nothing said before it counts any more. Waits for an AI that is still opening.
#[tauri::command(async)]
pub fn rick_forget_talk(rick: State<Rick>) {
    let _one_at_a_time = rick.busy.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(began) = rick.conversation().began() { rick.past.forget(|one| one.id >= began); }
    rick.forgets_talk();
}

/// What an AI would be told about this computer, for the user to see.
#[tauri::command(async)]
pub fn rick_computer(rick: State<Rick>, past: Keeps) -> Vec<this_computer::Fact> { rick.computer(past) }
/// The user changed what an AI is told when it opens, so the one that is open closes.
#[tauri::command(async)]
pub fn rick_hear_anew(rick: State<Rick>) {
    let _one_at_a_time = rick.busy.lock().unwrap_or_else(PoisonError::into_inner);
    rick.closes_who_heard();
}

/// The past conversations, the newest first. What is over by now goes away.
#[tauri::command(async)]
pub fn rick_past(rick: State<Rick>, days: u32) -> Vec<Said> { rick.past.all(days) }
/// Some of them, or all when there are no `ids`. The AI that is open may have heard them, so it closes. Says whether it worked.
#[tauri::command(async)]
pub fn rick_past_forget(rick: State<Rick>, ids: Option<Vec<u64>>) -> bool {
    let _one_at_a_time = rick.busy.lock().unwrap_or_else(PoisonError::into_inner);
    let is_done = rick.past.forget(|one| ids.as_ref().is_none_or(|ids| ids.contains(&one.id)));
    match ids { Some(ids) => { rick.conversation().forget(&ids); rick.closes_who_heard() } None => rick.forgets_talk() }
    is_done
}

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
/// What the user chose not to be asked again.
#[tauri::command]
pub fn rick_always(rick: State<Rick>) -> Vec<Rule> { rick.always.all() }
#[tauri::command]
pub fn rick_always_forget(rick: State<Rick>, rule: Rule) -> Vec<Rule> { rick.always.forget(&rule); rick.always.all() }
/// The island opened.
pub fn start(app: &AppHandle) {
    if let Ok(folder) = app.path().app_local_data_dir() { 
        // The mode without questions of before allowed less, so whoever left it on accepts this one again.
        let _ = std::fs::remove_file(folder.join("rick-free.json"));
        app.state::<Rick>().free.restore(folder.join("rick-unlimited.json"));
        app.state::<Rick>().always.restore(folder.join("rick-always.json"));
        app.state::<Rick>().past.is_in(folder.join("rick-past.jsonl"));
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
    // The one still open has the old key.
    *rick.kept.lock().unwrap() = None;
    rick.resting.is_over(&id);
    if let Ok(_nobody_asks) = rick.busy.try_lock() { rick.close_what_is_left() }
    key.map_or_else(|| minds::key_vault::forget(&id), |key| minds::key_vault::keep(&id, &key))
}
/// For the uninstaller.
pub fn forget_keys() {
    for maker in minds::MAKERS.iter().filter(|maker| maker.needs_key) { minds::key_vault::forget(maker.id); }
    connections::forget_all();
}

#[tauri::command(async)]
pub fn rick_test(app: AppHandle, rick: State<Rick>, choice: Choice) -> trial::Trial {
    let trial = trial::try_out(&choice, &app.package_info().version.to_string());
    if trial.is_good() { rick.resting.is_over(&choice.id) }
    trial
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
    fn the_systems_close_when_no_ai_is_kept() {
        use connections::fake::{answer_as_old, serve};
        let place = format!("{}/mcp", serve(|asked, _| (200, answer_as_old(&asked.body))));
        let connection: Connection = serde_json::from_value(json!({ "id": format!("left-{}", std::process::id()), "name": "Bank", "way": "address", "place": place, "is_old": true, "uses": [{ "id": "echo", "mark": "m", "does": "see", "is_direct": true }] })).unwrap();
        let rick = Rick::default();
        let open = || { rick.hub.ready(std::slice::from_ref(&connection), &Stop::default()); assert!(rick.hub.told(false).contains("Bank")) };
        open();
        *rick.kept.lock().unwrap() = Some(asleep());
        rick.close_what_is_left();
        assert!(rick.hub.told(false).contains("Bank"));
        *rick.kept.lock().unwrap() = None;
        rick.close_what_is_left();
        assert_eq!(rick.hub.told(false), "");
    }

    /// An AI that opens only when something is said to it.
    fn asleep() -> Open { let choice = Choice { id: "none".into(), model: String::new() }; Open::new(Talk::new(Box::new(minds::Later::new(&choice)), false), &choice) }

    #[test]
    fn forgetting_the_conversation_closes_the_ai_that_heard_it() {
        let rick = Rick::default();
        let said = |rick: &Rick| rick.conversation().recalled(0, conversation::Reach::Here, false).text;
        rick.conversation().begins("a timer of 20", "", conversation::Reach::Anywhere);
        rick.conversation().ends("ok");
        assert!(said(&rick).contains("a timer of 20"));
        *rick.kept.lock().unwrap() = Some(asleep());
        rick.forgets_talk();
        assert_eq!(said(&rick), "");
        assert!(rick.kept.lock().unwrap().is_some(), "it heard nothing, so it can be used");
        rick.kept.lock().unwrap().as_mut().unwrap().talk.brief("be brief".into());
        rick.forgets_talk();
        assert!(rick.kept.lock().unwrap().is_none());
    }

    #[derive(serde::Deserialize)]
    struct Phrase { ask: String, language: String, first: Vec<String>, input: Value }
    const GROUPS: usize = 6;
    const A_WEDNESDAY: &str = "2026-12-23T15:00, Wednesday. Next days: Thursday 2026-12-24, Friday 2026-12-25, Saturday 2026-12-26, Sunday 2026-12-27, Monday 2026-12-28, Tuesday 2026-12-29, Wednesday 2026-12-30";

    /// What the AI does first with a phrase, when it is not what was expected.
    fn slip(mind: &mut dyn minds::Mind, told_before: &str, phrase: &Phrase) -> Option<String> {
        let request = request::framed(A_WEDNESDAY, "Português", &phrase.ask);
        let said = match mind.say(&(told_before.to_string() + &request), &Stop::default()) { Ok(said) => said, Err(fail) => return Some(format!("{fail:?}")) };
        let Ok(answer) = catalog::read_answer(&said) else { return Some(format!("refused: {said}")) };
        if answer.language != phrase.language { println!("answered in \"{}\": {} -> \"{}\"", answer.language, phrase.ask, answer.say) }
        let (name, input) = answer.wanted.first().map_or(("", Value::Null), |one| (one.action.name, one.input.clone()));
        let is_right = phrase.first.iter().any(|first| first == name) && phrase.input.as_object().into_iter().flatten().all(|(field, value)| input[field] == *value);
        (!is_right).then(|| format!("{name} {input} \"{}\"", answer.say))
    }

    #[derive(serde::Deserialize)]
    struct Told { ask: String, #[serde(default)] keeps: Vec<String>, #[serde(default)] replaces: String }

    /// Whether a real AI keeps what matters about the user and leaves out the rest. It takes part of the user's plan:
    /// `RICK_MIND=codex cargo test real_memories -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_memories() {
        let named = std::env::var("RICK_MIND").unwrap_or("claude".into());
        let (id, model) = named.split_once(':').unwrap_or((&named, ""));
        let all: Vec<Told> = serde_json::from_str(include_str!("remembering.json")).unwrap();
        let known = [("city", "Mora em Olinda"), ("tea", "Gosta de chá")].map(|(id, text)| memories::Remembered { id: id.into(), text: text.into(), is_only_here: false, is_asked: false });
        let slip = |one: &Told| {
            let mut mind = (minds::maker(id).unwrap().open)(model, &rules()).unwrap();
            let mut told = memories::Known::default();
            let is_here = is_local(id);
            let message = told.news(&known, is_here) + &request::framed(A_WEDNESDAY, "Português", &one.ask);
            let said = match mind.say(&message, &Stop::default()) { Ok(said) => said, Err(fail) => return Some(format!("{} -> {fail:?}", one.ask)) };
            let kept: Vec<_> = Learned::read(&said).into_iter().filter_map(|kept| kept.trusted(catalog::Source::Own, &one.ask)).map(|kept| if is_here { told.without_wrong_place(kept) } else { kept }).collect();
            let text = kept.iter().map(|kept| kept.text.to_lowercase()).collect::<Vec<_>>().join(" | ");
            let is_right = one.keeps.is_empty() == kept.is_empty() && one.keeps.iter().all(|word| text.contains(word)) && kept.iter().all(|kept| kept.replaces.is_empty() || kept.replaces == one.replaces) && (one.replaces.is_empty() || kept.iter().any(|kept| kept.replaces == one.replaces));
            println!("{} {} -> {kept:?} {}", if is_right { "ok  " } else { "SLIP" }, one.ask, said["actions"]);
            (!is_right).then(|| one.ask.clone())
        };
        let slips: Vec<_> = if minds::maker(id).unwrap().is_local { all.iter().filter_map(slip).collect() } else {
            all.chunks(all.len().div_ceil(GROUPS)).flat_map(|group| std::thread::scope(|scope| group.iter().map(|one| scope.spawn(|| slip(one))).collect::<Vec<_>>().into_iter().filter_map(|asked| asked.join().unwrap()).collect::<Vec<_>>())).collect()
        };
        println!("{named}: {} of {} right", all.len() - slips.len(), all.len());
        assert!(slips.len() * 10 <= all.len(), "{slips:?}");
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
        let told_first = Talk::new(Box::new(NoMind), false).brief(briefing(&briefing::Instructions { text: std::env::var("RICK_INSTRUCTIONS").unwrap_or_default(), ..Default::default() }, "", false));
        let started = std::time::Instant::now();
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
