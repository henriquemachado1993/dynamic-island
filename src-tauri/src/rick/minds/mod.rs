//! The AIs Rick can use. Each one is a file here that answers a text with the JSON of the catalog, and nothing else: the
//! loop, the permissions and the actions are the same for all of them. A new AI is one more file and one more `Maker`.

mod acp;
mod anthropic_key;
mod antigravity;
mod claude;
mod codex;
mod copilot;
mod gemini;
mod grok;
mod later;
pub mod key_vault;
pub mod line_program;
pub mod ollama;
pub mod ollama_setup;
mod openai;
pub mod rpc;
pub mod trouble;
pub mod web;

pub use later::Later;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Why there is no answer. The page has a text for each. `Meddled`: it tried to act by itself, and was closed.
#[derive(Clone, Copy, PartialEq, Debug, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Fail { Missing, SignedOut, Limit, Offline, Slow, Stopped, Format, Endless, NoMind, Meddled }

impl Fail {
    /// Another AI may take the request over. A bad answer is not a reason to change.
    pub fn is_out(self) -> bool {
        matches!(self, Fail::Missing | Fail::SignedOut | Fail::Limit | Fail::Offline)
    }
}

/// The user gave up, or it took too long. Time spent waiting for the user does not count: `without` gives it back.
#[derive(Clone)]
pub struct Stop { asked: Arc<AtomicBool>, until: Arc<Mutex<Until>> }
/// `last` is for an AI that is still writing: a whole page takes longer than an answer.
#[derive(Clone, Copy)]
struct Until { usual: Instant, last: Instant }

/// Enough for a routine that goes through several systems. The user can stop it at any moment.
const PATIENCE: Duration = Duration::from_secs(120);
const PATIENCE_WHILE_WRITING: Duration = Duration::from_secs(300);
/// One that stopped writing for this long is stuck.
const BETWEEN_WORDS: Duration = Duration::from_secs(30);

impl Default for Stop {
    fn default() -> Self { let now = Instant::now(); Stop::ending(Until { usual: now + PATIENCE, last: now + PATIENCE_WHILE_WRITING }) }
}
impl Stop {
    fn ending(until: Until) -> Self { Stop { asked: Arc::default(), until: Arc::new(Mutex::new(until)) } }
    pub fn lasting(patience: Duration) -> Self { let end = Instant::now() + patience; Stop::ending(Until { usual: end, last: end }) }
    /// For one step of the work, which has less time than the whole. Giving up on the whole gives up on it too.
    pub fn within(&self, patience: Duration) -> Self { let end = self.until.lock().unwrap().usual.min(Instant::now() + patience); Stop { asked: self.asked.clone(), until: Arc::new(Mutex::new(Until { usual: end, last: end })) } }
    /// A piece of the answer came.
    pub fn is_writing(&self) { let mut until = self.until.lock().unwrap(); until.usual = until.usual.max(Instant::now() + BETWEEN_WORDS).min(until.last) }
    /// For an AI that gives its answer only when it is whole, so nobody knows whether it is still writing.
    pub fn writes_unseen(&self) { let mut until = self.until.lock().unwrap(); until.usual = until.last }
    pub fn ask(&self) { self.asked.store(true, Ordering::Relaxed) }
    pub fn is_asked(&self) -> bool { self.asked.load(Ordering::Relaxed) }
    pub fn without<T>(&self, wait: impl FnOnce() -> T) -> T {
        let started = Instant::now();
        let got = wait();
        let mut until = self.until.lock().unwrap();
        until.usual += started.elapsed();
        until.last += started.elapsed();
        drop(until);
        got
    }
    /// Why to stop now, if there is a reason.
    pub fn reason(&self) -> Option<Fail> {
        if self.is_asked() { Some(Fail::Stopped) } else { (Instant::now() >= self.until.lock().unwrap().usual).then_some(Fail::Slow) }
    }
}

/// One conversation with an AI, kept open because starting it is most of the wait.
pub trait Mind: Send {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail>;
    /// Whether it can go on after being stopped in the middle of an answer, as if that had not been asked. A program that
    /// still writes the old answer cannot.
    fn keeps_its_place(&self) -> bool { false }
    /// Little more fits in it. Some forget the beginning without a word, and that is where the instructions of the user are.
    fn is_full(&self) -> bool { false }
    /// One that opens only when it is spoken to opens now, because the user is about to.
    fn wakes(&mut self) {}
}

/// The choice of the AI itself, for those that do not list their models.
const AUTOMATIC: &str = "auto";

pub struct Rules { pub system: String, pub schema: Value }

#[derive(serde::Serialize)]
pub struct Found { id: &'static str, is_here: bool, is_local: bool, is_proven: bool, needs_key: bool, models: Vec<String> }

pub struct Maker {
    pub id: &'static str,
    /// What is said to it does not leave this computer.
    pub is_local: bool,
    pub open: fn(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail>,
    /// Tried for real by whoever wrote it. The others are turned on only after passing the test on the computer they run.
    pub is_proven: bool,
    /// Reached over the internet with a key the user pastes, instead of through a program.
    pub needs_key: bool,
    pub program: fn() -> Option<PathBuf>,
    models: fn() -> Vec<String>,
}

pub const MAKERS: &[Maker] = &[claude::MAKER, codex::MAKER, copilot::MAKER, grok::MAKER, antigravity::MAKER, ollama::MAKER, anthropic_key::MAKER, openai::MAKER, gemini::MAKER];

pub fn maker(id: &str) -> Option<&'static Maker> {
    MAKERS.iter().find(|maker| maker.id == id)
}

pub fn found() -> Vec<Found> {
    let find = |maker: &Maker| { let is_here = if maker.needs_key { key_vault::read(maker.id).is_some() } else { (maker.program)().is_some() }; Found { id: maker.id, is_here, is_local: maker.is_local, is_proven: maker.is_proven, needs_key: maker.needs_key, models: if is_here { (maker.models)() } else { vec![] } } };
    // Some have to start their program to say which models they have, so all are asked at once.
    std::thread::scope(|scope| MAKERS.iter().map(|maker| scope.spawn(move || find(maker))).collect::<Vec<_>>().into_iter().filter_map(|asked| asked.join().ok()).collect())
}

/// A folder apart for the programs that need one, with no project of the user in it.
fn own_folder(name: &str) -> PathBuf {
    let folder = std::env::temp_dir().join(crate::rick::OWN_FOLDER).join(name);
    let _ = std::fs::create_dir_all(&folder);
    folder
}

/// The JSON in an answer that may have words or marks around it. Null when there is none, which the loop refuses.
fn json_in(text: &str) -> Value {
    text.find('{').zip(text.rfind('}')).and_then(|(from, to)| serde_json::from_str(text.get(from..=to)?).ok()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_json_is_found_among_words() {
        assert_eq!(json_in("Sure:\n```json\n{\"a\":{\"b\":1}}\n```"), serde_json::json!({ "a": { "b": 1 } }));
        for text in ["", "no", "} {", "{ not json }"] { assert_eq!(json_in(text), Value::Null, "{text}") }
    }

    #[test]
    fn waiting_for_the_user_does_not_count() {
        let stop = Stop::default();
        stop.until.lock().unwrap().usual = Instant::now() + Duration::from_millis(60);
        stop.without(|| std::thread::sleep(Duration::from_millis(90)));
        assert_eq!(stop.reason(), None);
        std::thread::sleep(Duration::from_millis(70));
        assert_eq!(stop.reason(), Some(Fail::Slow));
        stop.ask();
        assert_eq!(stop.reason(), Some(Fail::Stopped));
    }

    #[test]
    fn one_that_is_still_writing_has_longer_but_not_for_ever() {
        let stop = Stop::default();
        let late = Instant::now() - Duration::from_secs(1);
        stop.until.lock().unwrap().usual = late;
        assert_eq!(stop.reason(), Some(Fail::Slow));
        stop.is_writing();
        assert_eq!(stop.reason(), None);
        *stop.until.lock().unwrap() = Until { usual: late, last: late };
        stop.is_writing();
        assert_eq!(stop.reason(), Some(Fail::Slow));
        let step = Stop::default().within(Duration::ZERO);
        step.is_writing();
        step.writes_unseen();
        assert_eq!(step.reason(), Some(Fail::Slow));
    }

    #[test]
    fn a_step_has_less_time_than_the_whole() {
        let whole = Stop::default();
        let step = whole.within(Duration::ZERO);
        assert_eq!((step.reason(), whole.reason()), (Some(Fail::Slow), None));
        let step = whole.within(Duration::from_secs(5));
        whole.ask();
        assert_eq!(step.reason(), Some(Fail::Stopped));
    }

    /// Asks the real services with a key that was made up, so nothing is spent: `cargo test a_made_up_key -- --ignored`.
    #[test]
    #[ignore]
    fn a_made_up_key_is_refused_by_every_service() {
        for maker in MAKERS.iter().filter(|maker| maker.needs_key) {
            assert!(key_vault::keep(maker.id, "made-up-key-that-does-not-exist-0000"));
            trouble::take();
            let rules = Rules { system: "Answer in JSON.".into(), schema: serde_json::json!({ "type": "object" }) };
            let said = (maker.open)("", &rules).and_then(|mut mind| mind.say("hi", &Stop::default()));
            println!("{}: {said:?}, models {:?}, {}", maker.id, (maker.models)(), trouble::take());
            key_vault::forget(maker.id);
            assert_eq!(said, Err(Fail::SignedOut), "{}", maker.id);
        }
    }
}
