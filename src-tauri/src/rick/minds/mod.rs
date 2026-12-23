//! The AIs Rick can use. Each one is a file here that answers a text with the JSON of the catalog, and nothing else: the
//! loop, the permissions and the actions are the same for all of them. A new AI is one more file and one more `Maker`.

mod claude;
mod line_program;
mod ollama;

use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Why there is no answer. The page has a text for each.
#[derive(Clone, Copy, PartialEq, Debug, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Fail { Missing, SignedOut, Limit, Offline, Slow, Stopped, Format, Endless, NoMind }

impl Fail {
    /// Another AI may take the request over. A bad answer is not a reason to change.
    pub fn is_out(self) -> bool {
        matches!(self, Fail::Missing | Fail::SignedOut | Fail::Limit | Fail::Offline)
    }
}

/// The user gave up, or it took too long. Time spent waiting for the user does not count: `without` gives it back.
#[derive(Clone)]
pub struct Stop { asked: Arc<AtomicBool>, until: Arc<std::sync::Mutex<Instant>> }

const PATIENCE: Duration = Duration::from_secs(60);

impl Default for Stop {
    fn default() -> Self { Stop { asked: Arc::default(), until: Arc::new(std::sync::Mutex::new(Instant::now() + PATIENCE)) } }
}
impl Stop {
    pub fn ask(&self) { self.asked.store(true, Ordering::Relaxed) }
    pub fn is_asked(&self) -> bool { self.asked.load(Ordering::Relaxed) }
    pub fn without<T>(&self, wait: impl FnOnce() -> T) -> T {
        let started = Instant::now();
        let got = wait();
        *self.until.lock().unwrap() += started.elapsed();
        got
    }
    /// Why to stop now, if there is a reason.
    pub fn reason(&self) -> Option<Fail> {
        if self.is_asked() { Some(Fail::Stopped) } else { (Instant::now() >= *self.until.lock().unwrap()).then_some(Fail::Slow) }
    }
}

/// One conversation with an AI, kept open because starting it is most of the wait.
pub trait Mind: Send {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail>;
}

pub struct Rules { pub system: String, pub schema: Value }

#[derive(serde::Serialize)]
pub struct Found { id: &'static str, is_here: bool, is_local: bool, models: Vec<String> }

pub struct Maker {
    pub id: &'static str,
    /// What is said to it does not leave this computer.
    pub is_local: bool,
    pub open: fn(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail>,
    is_here: fn() -> bool,
    models: fn() -> Vec<String>,
}

pub const MAKERS: &[Maker] = &[claude::MAKER, ollama::MAKER];

pub fn maker(id: &str) -> Option<&'static Maker> {
    MAKERS.iter().find(|maker| maker.id == id)
}

pub fn found() -> Vec<Found> {
    MAKERS.iter().map(|maker| { let is_here = (maker.is_here)(); Found { id: maker.id, is_here, is_local: maker.is_local, models: if is_here { (maker.models)() } else { vec![] } } }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waiting_for_the_user_does_not_count() {
        let stop = Stop::default();
        *stop.until.lock().unwrap() = Instant::now() + Duration::from_millis(60);
        stop.without(|| std::thread::sleep(Duration::from_millis(90)));
        assert_eq!(stop.reason(), None);
        std::thread::sleep(Duration::from_millis(70));
        assert_eq!(stop.reason(), Some(Fail::Slow));
        stop.ask();
        assert_eq!(stop.reason(), Some(Fail::Stopped));
    }
}
