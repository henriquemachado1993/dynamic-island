//! The island as the page shows it: each question and each action goes there with a ticket, and waits for its answer.

use super::catalog::Wanted;
use super::minds::Stop;
use super::turn::{Island, Why};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const ANSWER_WITHIN: Duration = Duration::from_secs(180);
const ACTS_WITHIN: Duration = Duration::from_secs(15);
const LOOKS_EVERY: Duration = Duration::from_millis(100);

/// What the page has not answered yet. A ticket is good for one answer.
#[derive(Default)]
pub struct Tickets { open: Mutex<HashMap<u64, Sender<Value>>>, last: AtomicU64 }
impl Tickets {
    fn take(&self, answer: Sender<Value>) -> u64 {
        let ticket = self.last.fetch_add(1, Ordering::Relaxed) + 1;
        self.open.lock().unwrap().insert(ticket, answer);
        ticket
    }
    fn close(&self, ticket: u64) -> Option<Sender<Value>> {
        self.open.lock().unwrap().remove(&ticket)
    }
    pub fn answer(&self, ticket: u64, value: Value) {
        if let Some(answer) = self.close(ticket) { let _ = answer.send(value); }
    }
}

pub struct Page<'a> { pub app: &'a AppHandle, pub tickets: &'a Tickets, pub stop: &'a Stop }

impl Page<'_> {
    fn put(&self, kind: &str, details: Value, within: Duration) -> Option<Value> {
        let (answer, answered) = channel();
        let ticket = self.tickets.take(answer);
        let _ = self.app.emit("rick", json!({ "kind": kind, "ticket": ticket, "details": details }));
        let started = Instant::now();
        let got = loop {
            match answered.recv_timeout(LOOKS_EVERY) {
                Ok(value) => break Some(value),
                Err(RecvTimeoutError::Timeout) if started.elapsed() < within && !self.stop.is_asked() => {}
                Err(_) => break None,
            }
        };
        self.tickets.close(ticket);
        if got.is_none() { let _ = self.app.emit("rick", json!({ "kind": "closed", "ticket": ticket })); }
        got
    }
}
fn told<'a>(wanted: impl IntoIterator<Item = &'a Wanted>) -> Value {
    wanted.into_iter().map(|one| json!({ "name": one.action.name, "input": one.input })).collect()
}
impl Island for Page<'_> {
    fn check(&self, wanted: &[Wanted]) -> Vec<Option<String>> {
        let reasons = self.put("check", told(wanted), ACTS_WITHIN).unwrap_or_default();
        (0..wanted.len()).map(|i| match reasons[i].as_str() { Some("") => None, Some(why) => Some(why.into()), None => Some("the island did not answer".into()) }).collect()
    }
    fn ask(&self, wanted: &[&Wanted], why: Why) -> bool {
        let question = json!({ "items": told(wanted.iter().copied()), "is_deleting": why.is_deleting, "has_read_outside": why.has_read_outside });
        self.stop.without(|| self.put("ask", question, ANSWER_WITHIN)) == Some(Value::Bool(true))
    }
    fn run(&self, wanted: &Wanted) -> Result<Value, String> {
        let done = self.put("run", json!({ "name": wanted.action.name, "input": wanted.input }), ACTS_WITHIN).ok_or("the island did not answer")?;
        match done["error"].as_str() { Some(why) => Err(why.into()), None => Ok(done["result"].clone()) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ticket_is_good_for_one_answer() {
        let (tickets, (answer, answered)) = (Tickets::default(), channel());
        let ticket = tickets.take(answer);
        tickets.answer(ticket + 1, Value::Bool(true));
        assert!(answered.try_recv().is_err());
        tickets.answer(ticket, Value::Bool(false));
        tickets.answer(ticket, Value::Bool(true));
        assert_eq!(answered.try_iter().collect::<Vec<_>>(), [Value::Bool(false)]);
    }
}
