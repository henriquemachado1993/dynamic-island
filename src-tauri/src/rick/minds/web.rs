//! What the AIs with a key have in common: asking over the internet without holding the island, and why it failed.

use super::{trouble, Fail, Stop};
use serde_json::Value;
use std::future::Future;
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::time::Duration;

const LOOKS_EVERY: Duration = Duration::from_millis(50);
/// A list is only worth a short wait: without it there is still the usual model.
pub const LISTS_WITHIN: Duration = Duration::from_secs(8);
/// Enough for the longest answer of the catalog, thinking included.
pub const MOST_WRITTEN: u32 = 8000;

/// Waits here, but not longer than the user wants to. Giving up closes the connection.
pub fn wait<T: Send + 'static>(stop: &Stop, work: impl Future<Output = T> + Send + 'static) -> Result<T, Fail> {
    let (give, take) = channel();
    // A command of the island already runs on one of the threads that do this work. Handed over from there, the task would
    // wait in the queue of that same thread, which is stopped here waiting for it: so it is handed over from another.
    let hand_over = std::thread::spawn(move || tauri::async_runtime::spawn(async move { let _ = give.send(work.await); }));
    let task = hand_over.join().map_err(|_| Fail::Offline)?;
    loop {
        if let Some(reason) = stop.reason() { task.abort(); return Err(reason) }
        match take.recv_timeout(LOOKS_EVERY) {
            Ok(done) => return Ok(done),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return Err(Fail::Offline),
        }
    }
}

/// `text` is what the service said about it. It is told only when it cannot have a piece of the key in it.
pub fn why(status: u16, text: &str) -> Fail {
    let says = |words: &[&str]| { let text = text.to_lowercase(); words.iter().any(|word| text.contains(word)) };
    let fail = match status {
        401 | 403 => Fail::SignedOut,
        400 if says(&["api_key_invalid", "api key"]) => Fail::SignedOut,
        402 | 429 => Fail::Limit,
        400 if says(&["credit balance", "billing"]) => Fail::Limit,
        404 => Fail::Missing,
        400 if says(&["model"]) => Fail::Missing,
        400..500 => Fail::Format,
        _ => Fail::Offline,
    };
    if fail == Fail::SignedOut { trouble::note(&format!("the key was not accepted ({status})")) } else { trouble::note(&format!("{status}: {text}")) }
    fail
}

pub fn call(request: reqwest::RequestBuilder, stop: &Stop) -> Result<Value, Fail> {
    let work = async move {
        let answer = request.send().await.map_err(|error| { trouble::note(&error.without_url().to_string()); Fail::Offline })?;
        let status = answer.status();
        let text = answer.text().await.map_err(|_| Fail::Offline)?;
        if !status.is_success() { return Err(why(status.as_u16(), &text)) }
        serde_json::from_str(&text).map_err(|_| Fail::Format)
    };
    wait(stop, work)?
}

/// One for all: a connection already open saves the hellos of the next request.
pub fn client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(reqwest::Client::new)
}

/// While trying the island, a server of this computer can take the place of the service.
pub fn place(usual: &str) -> String {
    #[cfg(debug_assertions)]
    if let Ok(trial) = std::env::var("ISLAND_TEST_AI") { return trial }
    usual.into()
}

/// A conversation in plain texts: what was asked, what was answered. Nothing of it is kept by the service.
pub struct Said { pub is_user: bool, pub text: String }
/// Asks with what was said so far, and keeps both sides only when an answer came.
pub fn go_on(past: &mut Vec<Said>, text: &str, ask: impl FnOnce(&[Said]) -> Result<String, Fail>) -> Result<Value, Fail> {
    past.push(Said { is_user: true, text: text.into() });
    let answer = ask(past).inspect_err(|_| { past.pop(); })?;
    let read = super::json_in(&answer);
    past.push(Said { is_user: false, text: answer });
    Ok(read)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_failure_has_its_reason() {
        for (status, text, fail) in [
            (401, "Incorrect API key provided", Fail::SignedOut), (403, "", Fail::SignedOut), (400, r#"{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}"#, Fail::SignedOut), (429, "insufficient_quota", Fail::Limit), (402, "", Fail::Limit),
            (400, "Your credit balance is too low", Fail::Limit), (404, "model_not_found", Fail::Missing), (400, "unknown field", Fail::Format), (503, "UNAVAILABLE", Fail::Offline),
        ] { assert_eq!(why(status, text), fail, "{status} {text}") }
    }

    #[test]
    fn giving_up_does_not_wait_for_the_answer() {
        let stop = Stop::default();
        stop.ask();
        assert_eq!(wait(&stop, std::future::pending::<()>()), Err(Fail::Stopped));
        assert_eq!(wait(&Stop::default(), async { 7 }), Ok(7));
    }

    #[test]
    fn a_command_of_the_island_can_wait_too() {
        let (give, take) = channel();
        tauri::async_runtime::spawn(async move { let _ = give.send(wait(&Stop::default(), async { 7 })); });
        assert_eq!(take.recv_timeout(Duration::from_secs(5)), Ok(Ok(7)));
    }

    #[test]
    fn what_failed_is_not_part_of_the_conversation() {
        let mut past = vec![];
        assert_eq!(go_on(&mut past, "a", |_| Err(Fail::Offline)), Err(Fail::Offline));
        assert!(past.is_empty());
        go_on(&mut past, "b", |said| { assert_eq!(said.len(), 1); Ok("{\"x\":1}".into()) }).unwrap();
        assert_eq!(past.iter().map(|one| (one.is_user, one.text.as_str())).collect::<Vec<_>>(), [(true, "b"), (false, "{\"x\":1}")]);
    }
}
