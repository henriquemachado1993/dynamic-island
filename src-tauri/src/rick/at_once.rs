//! "Open YouTube", "open Discord", "look for Queen on YouTube": done without any AI, when the name leaves no doubt. Only the
//! words of the user come here, what they mean is found in lists of this side, and the same door decides (`gate.rs`): in a
//! mode that asks before each step, it goes to the AI, which knows how to ask.

use super::actions::{sure_program, sure_search, sure_site, Done, Prepared};
use super::catalog::{Kind, Source};
use super::gate::{verdict_for, Mode, Verdict};
use super::minds::Stop;
use super::taught::{meant, Taught};
use super::Rick;
use serde_json::{json, Value};
use tauri::State;

/// `plays`: the first video found is played, which only YouTube has. `name` is what to open. To look for something, `words` and the `place`, or only the `place` with the words after it.
#[derive(serde::Deserialize, Default)]
#[serde(default)]
pub struct Opening { name: String, words: String, place: String, browser: String, plays: bool }
/// As the page shows any action done here.
#[derive(serde::Serialize)]
pub struct Opened { name: &'static str, input: Value, facts: Value }

type Found = (&'static str, Prepared);
/// A program with that very name comes first, then the site, and then a program that is almost it: "google" is the site even
/// with Google Chrome installed. A browser is only of a site.
fn found(asked: &str, browser: &str) -> Option<Found> {
    let site = || sure_site(asked, browser).map(|site| ("site.open", site));
    if !browser.is_empty() { return site() }
    let program = sure_program(asked);
    if program.as_ref().is_none_or(|program| !program.is_exact) { if let Some(site) = site() { return Some(site) } }
    program.map(|program| ("program.open", program.prepared))
}
fn wanted_by(opening: &Opening, taught: &[Taught]) -> Option<Found> {
    if !opening.place.is_empty() { return sure_search(&opening.place, &opening.words, &opening.browser).map(|search| ("site.open", search)) }
    found(meant(taught, &opening.name).unwrap_or(&opening.name), &opening.browser)
}

/// None when there is a doubt, and then the request goes on to the AI.
#[tauri::command(async)]
pub fn rick_open_at_once(rick: State<Rick>, opening: Opening, taught: Vec<Taught>, mode: Mode) -> Option<Opened> {
    let mode = rick.mode(mode);
    let does = |(name, Prepared { facts, act }): Found| -> Option<Opened> {
        if verdict_for(mode, name, Kind::Do, Source::Own) != Verdict::Do { return None }
        let _: Done = act(&Stop::default()).inspect_err(|why| crate::problem_log::note("rick", || why.clone())).ok()?;
        let input = if name == "site.open" { json!({ "address": facts["address"] }) } else { json!({ "name": facts["name"] }) };
        Some(Opened { name, input, facts })
    };
    // A program that did not open may still have a site.
    let opened = does(wanted_by(&opening, &taught)?);
    if let Some(Opened { facts, .. }) = opened.as_ref().filter(|_| opening.plays) {
        let site = super::actions::host_of(facts["address"].as_str().unwrap_or_default());
        if site == "www.youtube.com" { super::sight::plays_first_video(site.into(), facts["words"].as_str().unwrap_or_default().into()) }
    }
    opened.or_else(|| does(("site.open", sure_site(&opening.name, "")?)))
}

/// What a name would open, for the user to teach another name for it: as it is called here, or nothing.
#[tauri::command(async)]
pub fn rick_opens_what(asked: String) -> Option<String> { found(&asked, "")?.1.facts["name"].as_str().map(String::from) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_opens_by_its_name_and_what_is_neither_is_for_the_ai() {
        let (name, site) = found("Netflix", "").unwrap();
        assert!(name == "program.open" || site.facts["address"] == "https://www.netflix.com");
        for asked in ["", "o relatório de março que eu fiz", "youtube e procura bolo"] { assert!(found(asked, "").is_none(), "{asked}") }
        assert!(found("youtube", "a browser that is not here").is_none());
    }

    #[test]
    fn a_taught_name_and_a_search_are_found() {
        let taught = [Taught { name: "serviço".into(), opens: "Trello".into(), is_told: true }];
        let facts = |opening: Opening| wanted_by(&opening, &taught).map(|(_, prepared)| prepared.facts);
        assert_eq!(facts(Opening { name: "servico".into(), ..Default::default() }).unwrap()["name"], "Trello");
        let search = facts(Opening { place: "youtube".into(), words: "queen".into(), ..Default::default() }).unwrap();
        assert_eq!((search["name"].as_str(), search["words"].as_str()), (Some("YouTube"), Some("queen")));
        assert!(facts(Opening { place: "documentos".into(), words: "contrato".into(), ..Default::default() }).is_none());
    }

    #[test]
    fn both_actions_are_of_the_kind_the_door_hears() {
        for name in ["program.open", "site.open"] { assert_eq!(crate::rick::catalog::ACTIONS.iter().find(|action| action.name == name).unwrap().kind, Kind::Do) }
    }
}
