//! "Open YouTube", "open Discord": done without any AI, when the name leaves no doubt. Only the words of the user come here,
//! what they mean is found in lists of this side, and the same door decides (`gate.rs`): in a mode that asks before each step,
//! it goes to the AI, which knows how to ask.

use super::actions::{sure_program, sure_site, Prepared};
use super::catalog::{Kind, Source};
use super::gate::{verdict_for, Mode, Verdict};
use super::minds::Stop;
use super::Rick;
use serde_json::Value;
use tauri::State;

/// As the page shows any action done here.
#[derive(serde::Serialize)]
pub struct Opened { name: &'static str, input: Value, facts: Value }

/// A program with that very name comes first, then the site, and then a program that is almost it: "google" is the site even
/// with Google Chrome installed.
fn found(asked: &str) -> Option<(&'static str, Prepared)> {
    let program = sure_program(asked);
    if program.as_ref().is_none_or(|program| !program.is_exact) { if let Some(site) = sure_site(asked) { return Some(("site.open", site)) } }
    program.map(|program| ("program.open", program.prepared))
}

/// None when there is a doubt, and then the request goes on to the AI.
#[tauri::command(async)]
pub fn rick_open_at_once(rick: State<Rick>, asked: String, mode: Mode) -> Option<Opened> {
    let (name, Prepared { facts, act }) = found(&asked)?;
    if verdict_for(rick.mode(mode), name, Kind::Do, Source::Own) != Verdict::Do { return None }
    act(&Stop::default()).inspect_err(|why| crate::problem_log::note("rick", || why.clone())).ok()?;
    let input = if name == "site.open" { serde_json::json!({ "address": facts["address"] }) } else { facts.clone() };
    Some(Opened { name, input, facts })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_opens_by_its_name_and_what_is_neither_is_for_the_ai() {
        let (name, site) = found("Netflix").unwrap();
        assert!(name == "program.open" || site.facts["address"] == "https://www.netflix.com");
        for asked in ["", "o relatório de março que eu fiz", "youtube e procura bolo"] { assert!(found(asked).is_none(), "{asked}") }
    }

    #[test]
    fn both_actions_are_of_the_kind_the_door_hears() {
        for name in ["program.open", "site.open"] { assert_eq!(crate::rick::catalog::ACTIONS.iter().find(|action| action.name == name).unwrap().kind, Kind::Do) }
    }
}
