//! Seeing the window in front and clicking in it. On by default, with a switch (`cfg.rick.sees`), and only when a request
//! needs it. `closed.rs` says where he never looks, `guarded.rs` which buttons wait for the user in every mode, and what was
//! read counts as a text from outside: it may hide orders.

mod closed;
mod guarded;
mod pick;
mod reader;

use super::actions::{front_window, host_of, FrontWindow, Prepared, Done};
use super::catalog::{Kind as Does, Source};
use super::gate::{verdict_for, Mode, Verdict};
use super::Rick;
use pick::{pointed, video_about, Pointed};
use reader::{Eyes, Seen};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::State;
use windows::Win32::Foundation::HWND;

const MOST_TOLD: usize = 150;
const NOT_READ: &str = "this window could not be read";
const CHANGED: &str = "the window changed meanwhile: use screen.look again";
const WRONG_LINE: &str = "name has to be a whole line of screen.look, such as '12 Settings', with its number";
pub const IS_OFF: &str = "seeing the screen is turned off. The user turns it on in Settings, Rick, Permissions";

/// What the AI was last told, by number, so that a click is on what it saw.
#[derive(Default)]
pub struct LastLook(Mutex<Option<(isize, Vec<String>)>>);

/// The window of the user, read, if it is one that may be.
fn front() -> Result<(FrontWindow, Seen), String> {
    let window = front_window().ok_or("there is no window open")?;
    let is_browser = crate::media_source::is_browser(window.file.rsplit('\\').next().unwrap_or_default());
    if closed::is_program_closed(&window.file) || closed::runs_as_administrator(window.process) { return Err(closed::WHY.into()) }
    let seen = Eyes::open().and_then(|eyes| eyes.look(HWND(window.handle as _), is_browser)).map_err(|_| NOT_READ)?;
    if closed::is_page_closed(&seen.reading, is_browser) { return Err(closed::WHY.into()) }
    Ok((window, seen))
}
fn site_of(seen: &Seen) -> Option<String> { seen.reading.address.as_deref().map(host_of).filter(|host| !host.is_empty()).map(String::from) }

pub fn look(last: &LastLook) -> Result<Prepared, String> {
    let (window, seen) = front()?;
    let things: Vec<Value> = seen.reading.things.iter().take(MOST_TOLD).enumerate().map(|(at, thing)| line_of(at + 1, &thing.name).into()).collect();
    *last.0.lock().unwrap() = Some((window.handle, seen.reading.things.iter().take(MOST_TOLD).map(|thing| thing.name.clone()).collect()));
    let told = json!({ "program": window.program, "site": site_of(&seen), "in_sight": things });
    // The page tells the user where he looked.
    Ok(Prepared::new(json!({ "connection": window.program }), move |_| Ok(Done::telling(told))))
}

/// `find` picks one thing. It is looked for again when it is time to click, and has to be the same.
fn clicking(find: impl Fn(&Seen) -> Option<usize> + Send + 'static) -> Result<Option<Prepared>, String> {
    let (window, seen) = front()?;
    let Some(at) = find(&seen) else { return Ok(None) };
    let thing = seen.reading.things[at].clone();
    let facts = json!({ "name": thing.name, "program": window.program, "site": site_of(&seen), "is_guarded": guarded::is_guarded(&thing) });
    Ok(Some(Prepared::new(facts, move |_| {
        let (now, seen) = front()?;
        let at = find(&seen).filter(|at| now.handle == window.handle && seen.reading.things[*at].name == thing.name && seen.reading.things[*at].kind == thing.kind).ok_or(CHANGED)?;
        seen.click(at).map_err(|_| format!("'{}' did not take the click", thing.name))?;
        Ok(Done::plainly())
    })))
}
fn line_of(number: usize, name: &str) -> String { format!("{number} {name}") }
/// By the line the AI was told, where the number and the name have to agree.
pub fn click(input: &Value, last: &LastLook) -> Result<Prepared, String> {
    let (number, name) = input["name"].as_str().and_then(|line| line.trim().split_once(' ')).and_then(|(number, name)| Some((number.trim_end_matches(['.', ':']).parse::<usize>().ok()?, name.trim()))).ok_or(WRONG_LINE)?;
    let (handle, names) = last.0.lock().unwrap().clone().ok_or("use screen.look first")?;
    let known = number.checked_sub(1).and_then(|at| names.get(at)).filter(|known| super::actions::same_name(known, name) || !name.is_empty() && known.starts_with(name)).cloned().ok_or(WRONG_LINE)?;
    if front_window().is_none_or(|window| window.handle != handle) { return Err(CHANGED.into()) }
    // Among those with the same name, the one in the same turn.
    let turn = names[..number - 1].iter().filter(|other| **other == known).count();
    clicking(move |seen| seen.reading.things.iter().enumerate().filter(|(_, thing)| thing.name == known).nth(turn).map(|(at, _)| at))?.ok_or_else(|| CHANGED.into())
}

#[derive(serde::Serialize)]
pub struct Clicked { name: &'static str, input: Value, facts: Value }
/// "Abre o segundo vídeo", "clica em Início": without any AI. None when there is a doubt, when it waits for the user, or in
/// a mode that asks: the AI knows how to.
#[tauri::command(async)]
pub fn rick_click_at_once(rick: State<Rick>, pointed_at: Pointed, mode: Mode) -> Option<Clicked> {
    let Prepared { facts, act } = clicking(move |seen| pointed(&seen.reading, &pointed_at)).ok()??;
    if facts["is_guarded"] == true || verdict_for(rick.mode(mode), "screen.click", Does::Do, Source::Own) != Verdict::Do { return None }
    act(&super::minds::Stop::default()).inspect_err(|why| crate::problem_log::note("rick", || why.clone())).ok()?;
    Some(Clicked { name: "screen.click", input: json!({ "name": facts["name"] }), facts })
}

const PAGE_OPENS_WITHIN: Duration = Duration::from_secs(10);
const LOOKS_EVERY: Duration = Duration::from_millis(700);
/// After a search on YouTube was opened: clicks the first video about it as soon as the page is there, and in front. Gives up
/// in silence, with the search still open.
pub fn plays_first_video(site: String, wanted: String) {
    std::thread::spawn(move || {
        let started = Instant::now();
        while started.elapsed() < PAGE_OPENS_WITHIN {
            std::thread::sleep(LOOKS_EVERY);
            let is_the_search = |seen: &Seen| site_of(seen).as_deref() == Some(site.as_str()) && seen.reading.address.as_deref().is_some_and(|address| address.contains("/results"));
            let Ok((_, seen)) = front() else { continue };
            if !is_the_search(&seen) { continue }
            if let Some(at) = video_about(&seen.reading, &wanted) { let _ = seen.click(at); return }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_click_needs_a_number_and_a_name_that_agree() {
        let last = LastLook::default();
        let ask = |number: u64, name: &str| click(&json!({ "name": format!("{number} {name}") }), &last).err().unwrap();
        assert!(ask(1, "Início").contains("screen.look first"));
        *last.0.lock().unwrap() = Some((-1, vec!["Início".into(), "Vídeos".into()]));
        for (number, name) in [(1, "Vídeos"), (0, "Início"), (3, "Início"), (1, "")] { assert!(ask(number, name).contains("whole line"), "{number} {name}") }
        assert_eq!(ask(1, "início"), CHANGED, "another window is in front");
    }

    /// What he would see in the window in front of whoever runs it, without its texts:
    /// `cargo test what_is_in_front -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn what_is_in_front() {
        let started = Instant::now();
        match front() { Ok((window, seen)) => println!("{}: {} things in {:?}", window.program, seen.reading.things.len(), started.elapsed()), Err(why) => println!("{why}") }
    }

    /// As an AI does it: looks, and clicks by the line it was told. The window in front has to have a button with this name:
    /// `RICK_CLICKS="Zebra verde" cargo test clicked_as_an_ai -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn a_thing_is_clicked_as_an_ai_does_it() {
        let (last, stop, name) = (LastLook::default(), crate::rick::minds::Stop::default(), std::env::var("RICK_CLICKS").unwrap());
        let told = (look(&last).unwrap().act)(&stop).unwrap().result;
        let line = told["in_sight"].as_array().unwrap().iter().filter_map(Value::as_str).find(|line| line.contains(&name)).expect("not in the window in front").to_string();
        let prepared = click(&json!({ "name": line }), &last).unwrap();
        println!("{line} -> {}", prepared.facts);
        if prepared.facts["is_guarded"] == false { (prepared.act)(&stop).map(|_| ()).unwrap(); }
    }
}
