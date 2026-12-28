//! The island as the page shows it: each question, and each action on the island, goes there with a ticket and waits for
//! its answer. What touches the computer is done here in Rust, and the page only shows it.

use super::always::{may_be_offered, rule_for, Always, Rule};
use super::actions::undo::Undos;
use super::actions::{is_almost, tells_a_secret, prepare, too_long, Prepared};
use super::catalog::{Kind, Wanted};
use super::connections::Hub;
use super::gate::{Mode, Nature};
use super::joining::Joining;
use super::minds::Stop;
use super::conversation::Reach;
use super::past::{Keeps, Past};
use super::actions::Done;
use super::passwords::without_passwords;
use super::sight::{self, LastLook};
use super::taught::{input_meant, Taught};
use super::turn::{Island, Why};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use super::voice::hear_while_asking;
use tauri::{AppHandle, Emitter};

const ANSWER_WITHIN: Duration = Duration::from_secs(180);
/// Seconds to say no before the computer turns off, in the mode without limits. The page counts them and answers.
const STARTS_ALONE_IN: u64 = 10;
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

/// The past conversations, and how far what this AI hears may have come from.
#[derive(Clone, Copy)]
pub struct Before<'a> { pub past: &'a Past, pub keeps: Keeps, pub allowed: Reach }

/// What the user chose, whatever the AI: what is not asked again, and their names for the programs.
#[derive(Clone, Copy)]
pub struct OfTheUser<'a> { pub always: &'a Always, pub taught: &'a [Taught], pub sees: bool, pub last_look: &'a LastLook }

pub struct Page<'a> {
    app: &'a AppHandle,
    tickets: &'a Tickets,
    undos: &'a Undos,
    joining: &'a Joining,
    hub: &'a Hub,
    before: Before<'a>,
    stop: &'a Stop,
    /// The AI runs on this computer.
    is_local: bool,
    mode: Mode,
    of_the_user: OfTheUser<'a>,
    /// What was checked and shown is what is done, by the order that asked for it.
    prepared: RefCell<HashMap<String, Prepared>>,
    /// The programs asked for in this request that are not here.
    missed: RefCell<Vec<String>>,
}

impl<'a> Page<'a> {
    pub fn new(app: &'a AppHandle, tickets: &'a Tickets, undos: &'a Undos, joining: &'a Joining, hub: &'a Hub, before: Before<'a>, stop: &'a Stop, is_local: bool, mode: Mode, of_the_user: OfTheUser<'a>) -> Self {
        Page { app, tickets, undos, joining, hub, before, stop, is_local, mode, of_the_user, prepared: RefCell::default(), missed: RefCell::default() }
    }

    fn tell(&self, kind: &str, details: Value) {
        let _ = self.app.emit("rick", json!({ "kind": kind, "details": details }));
    }

    /// One action as the page shows it. `facts` is what was found out about it here.
    fn told(&self, one: &Wanted) -> Value {
        json!({ "name": one.action.name, "input": one.input, "facts": self.prepared.borrow().get(&order_of(one)).map(|prepared| prepared.facts.clone()) })
    }

    fn run_here(&self, wanted: &Wanted, prepared: Prepared) -> Result<Value, String> {
        let mut shown = json!({ "name": wanted.action.name, "input": wanted.input, "facts": prepared.facts });
        // A big folder takes as long as it takes: that is not the AI being slow.
        let done = self.stop.without(|| (prepared.act)(self.stop))?;
        shown["undo"] = done.undo.map(|undo| self.undos.keep(undo)).into();
        // Looking at another system is told too, because something was sent there.
        // Opened in place of another that was not found, it is not what the name means.
        let opened = shown["facts"]["name"].as_str().unwrap_or_default().to_string();
        shown["is_another_way"] = is_another_way(&self.missed.borrow(), &opened).into();
        if self.nature(wanted).kind != Kind::See { self.tell("did", shown) } else if ["connection.use", "screen.look"].contains(&wanted.action.name) { self.tell("looked", shown["facts"].clone()) }
        Ok(done.result)
    }

    /// None for what the page does.
    fn prepare(&self, one: &Wanted) -> Option<Result<Prepared, String>> {
        let named = one.input["use"].as_str().unwrap_or_default();
        match one.action.name {
            "talk.find" => {
                let (Before { past, keeps, allowed }, of) = (self.before, |field: &str| one.input[field].as_str().unwrap_or_default());
                Some(past.find(of("words"), of("day"), keeps, allowed).map(|found| Prepared::new(Value::Null, move |_| Ok(Done::telling(found)))))
            }
            "screen.look" | "screen.click" if !self.of_the_user.sees => Some(Err(sight::IS_OFF.into())),
            "screen.look" => Some(sight::look(self.of_the_user.last_look)),
            "screen.click" => Some(sight::click(&one.input, self.of_the_user.last_look)),
            "connection.describe" => Some(self.hub.describe(named)),
            "connection.use" => Some(self.hub.prepare(named, &one.input["fields"])),
            // It would go with every request from then on.
            "memory.keep" if one.input["text"].as_str().is_some_and(tells_a_secret) => Some(Err("it has what looks like a password, and those are never remembered. Tell the user".into())),
            name => { let written = one.input[if name == "file.change" { "new" } else { "text" }].as_str().filter(|_| name.starts_with("file.")); written.and_then(|text| too_long(text, self.is_local)).map(Err).or_else(|| prepare(name, &input_meant(self.of_the_user.taught, one), self.mode == Mode::Free, self.is_local)) }
        }
    }

    fn rule(&self, one: &Wanted) -> Option<Rule> {
        let prepared = self.prepared.borrow();
        rule_for(one.action.name, &one.input, prepared.get(&order_of(one)).map_or(&Value::Null, |prepared| &prepared.facts))
    }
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
fn is_another_way(missed: &[String], opened: &str) -> bool { !missed.is_empty() && !missed.iter().any(|asked| is_almost(opened, asked)) }
fn order_of(wanted: &Wanted) -> String {
    format!("{}{}", wanted.action.name, wanted.input)
}
impl Island for Page<'_> {
    fn added(&self) -> Option<String> {
        self.stop.without(|| self.joining.take(|| self.stop.is_asked()))
    }
    fn check(&self, wanted: &[Wanted]) -> Vec<Option<String>> {
        self.prepared.borrow_mut().clear();
        // Counting what is in a folder is not the AI being slow either.
        let here: Vec<_> = self.stop.without(|| wanted.iter().map(|one| self.prepare(one)).collect());
        let has_missed = |(one, answer): (&Wanted, &Option<Result<Prepared, String>>)| (one.action.name == "program.open" && matches!(answer, Some(Err(_)))).then(|| one.input["name"].as_str().map(String::from)).flatten();
        self.missed.borrow_mut().extend(wanted.iter().zip(&here).filter_map(has_missed));
        let is_there = |answer: &Option<_>| answer.is_none();
        let there: Vec<_> = wanted.iter().zip(&here).filter(|(_, answer)| is_there(answer)).map(|(one, _)| self.told(one)).collect();
        let reasons = if there.is_empty() { Value::Null } else { self.put("check", there.into(), ACTS_WITHIN).unwrap_or_default() };
        let mut reasons = reasons.as_array().cloned().unwrap_or_default().into_iter();
        wanted.iter().zip(here).map(|(one, answer)| match answer {
            Some(Ok(prepared)) => { let is_twice = self.prepared.borrow_mut().insert(order_of(one), prepared).is_some(); is_twice.then(|| "asked twice".into()) }
            Some(Err(why)) => Some(why),
            None => match reasons.next().as_ref().and_then(Value::as_str) { Some("") => None, Some(why) => Some(why.into()), None => Some("the island did not answer".into()) },
        }).collect()
    }
    fn nature(&self, wanted: &Wanted) -> Nature {
        let is_guarded = wanted.action.name == "screen.click" && self.prepared.borrow().get(&order_of(wanted)).is_some_and(|prepared| prepared.facts["is_guarded"] == true);
        if is_guarded { return Nature { kind: Kind::Press, ..Nature::of(wanted.action) } }
        let there = (wanted.action.name == "connection.use").then(|| self.hub.nature(wanted.input["use"].as_str().unwrap_or_default())).flatten();
        there.unwrap_or_else(|| Nature::of(wanted.action))
    }
    fn is_always(&self, wanted: &Wanted) -> bool { self.rule(wanted).is_some_and(|rule| self.of_the_user.always.has(&rule)) }
    fn ask(&self, wanted: &[&Wanted], why: Why) -> bool {
        let items: Vec<_> = wanted.iter().map(|one| self.told(one)).collect();
        // Offered only when it is a plain question, and every step of it has a place of its own.
        let is_plain = !(why.is_deleting || why.is_running || why.is_pressing || why.starts_alone || why.has_read_outside) && may_be_offered(self.mode);
        let rules: Vec<_> = if is_plain { wanted.iter().map(|one| self.rule(one)).collect::<Option<_>>().unwrap_or_default() } else { vec![] };
        let question = json!({ "always": rules, "items": items, "is_deleting": why.is_deleting, "is_running": why.is_running, "is_pressing": why.is_pressing, "has_read_outside": why.has_read_outside, "starts_in": why.starts_alone.then_some(STARTS_ALONE_IN) });
        let answer = self.stop.without(|| hear_while_asking(self.app, || self.put("ask", question, ANSWER_WITHIN)));
        if !rules.is_empty() && answer.as_ref().and_then(Value::as_str) == Some("always") { self.of_the_user.always.add(rules); return true }
        answer == Some(Value::Bool(true))
    }
    fn run(&self, wanted: &Wanted) -> Result<Value, String> {
        let prepared = self.prepared.borrow_mut().remove(&order_of(wanted));
        if let Some(prepared) = prepared { return self.run_here(wanted, prepared) }
        let done = self.put("run", self.told(wanted), ACTS_WITHIN).ok_or("the island did not answer")?;
        match done["error"].as_str() { Some(why) => Err(why.into()), None => { let mut result = done["result"].clone(); without_passwords(&mut result); Ok(result) } }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_opens_in_place_of_a_missing_program_is_another_way() {
        let missed = |name: &str| vec![name.to_string()];
        assert!(is_another_way(&missed("Fortnite"), "Epic Games Launcher"));
        assert!(!is_another_way(&missed("discorde"), "Discord"), "only heard wrong");
        assert!(!is_another_way(&[], "Counter-Strike 2"));
    }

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
