//! "Always allow": what the user chose not to be asked again, for one action and one place, such as making files in Downloads.
//! It is chosen by a click on a question and kept here, never in the page. It counts only in the modes that already do
//! something by themselves, and never after a text from outside was read.

use super::gate::{Mode, Verdict};
use super::catalog::Source;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;

/// `place` is a folder as he says it, two of them for what goes from one to the other, or the radio.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Rule { action: String, place: String }
/// No file and no folder has it in the name.
const GOES_TO: &str = " > ";

/// What would be allowed from now on. None for what is always asked: deleting, reading, running and turning off are not here.
pub fn rule_for(action: &str, input: &Value, facts: &Value) -> Option<Rule> {
    let folder_of = |path: &Value| path.as_str().and_then(|path| path.rsplit_once('/')).map(|(folder, _)| folder.to_string());
    let from = || { let mut folders: Vec<_> = facts["items"].as_array()?.iter().filter_map(|item| item["folder"].as_str()).collect(); folders.dedup(); (folders.len() == 1).then(|| folders[0].to_string()) };
    let place = match action {
        "file.create" | "folder.create" => folder_of(&facts["to"]),
        "file.change" | "file.rename" => from(),
        "file.move" | "file.copy" => from().zip(facts["to"].as_str()).map(|(from, to)| format!("{from}{GOES_TO}{to}")),
        "radio.switch" => input["radio"].as_str().map(String::from),
        _ => None,
    }?;
    (!place.is_empty()).then(|| Rule { action: action.into(), place })
}
pub fn may_be_offered(mode: Mode) -> bool { matches!(mode, Mode::Auto | Mode::Files) }
/// Only a plain question goes away.
pub fn verdict_with(verdict: Verdict, mode: Mode, heard: Source, is_always: impl FnOnce() -> bool) -> Verdict {
    if verdict == Verdict::Ask && may_be_offered(mode) && heard != Source::Texts && is_always() { Verdict::Do } else { verdict }
}

#[derive(Default)]
pub struct Always { rules: Mutex<Vec<Rule>>, file: Mutex<Option<PathBuf>> }
impl Always {
    pub fn restore(&self, file: PathBuf) {
        *self.rules.lock().unwrap() = std::fs::read(&file).ok().and_then(|text| serde_json::from_slice(&text).ok()).unwrap_or_default();
        *self.file.lock().unwrap() = Some(file);
    }
    fn keep(&self, rules: &[Rule]) {
        let Some(file) = &*self.file.lock().unwrap() else { return };
        if let Err(error) = serde_json::to_vec(rules).map_err(std::io::Error::from).and_then(|text| std::fs::write(file, text)) { crate::problem_log::note("rick always", || error.to_string()) }
    }
    pub fn all(&self) -> Vec<Rule> { self.rules.lock().unwrap().clone() }
    pub fn has(&self, rule: &Rule) -> bool { self.rules.lock().unwrap().contains(rule) }
    pub fn add(&self, new: Vec<Rule>) {
        let mut rules = self.rules.lock().unwrap();
        for rule in new { if !rules.contains(&rule) { rules.push(rule) } }
        self.keep(&rules);
    }
    pub fn forget(&self, rule: &Rule) {
        let mut rules = self.rules.lock().unwrap();
        rules.retain(|one| one != rule);
        self.keep(&rules);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_rule_is_of_one_action_in_one_place() {
        let place = |action: &str, facts: Value| rule_for(action, &json!({ "radio": "wifi" }), &facts).map(|rule| rule.place);
        let items = |folders: &[&str]| folders.iter().map(|folder| json!({ "folder": folder })).collect::<Value>();
        assert_eq!(place("file.create", json!({ "to": "Desktop/notas/a.txt" })).as_deref(), Some("Desktop/notas"));
        assert_eq!(place("file.move", json!({ "items": items(&["Downloads", "Downloads"]), "to": "Documents" })).as_deref(), Some("Downloads > Documents"));
        assert_eq!(place("file.move", json!({ "items": items(&["Downloads", "Desktop"]), "to": "Documents" })), None);
        assert_eq!(place("radio.switch", Value::Null).as_deref(), Some("wifi"));
        for action in ["file.delete", "file.read", "script.run", "computer.shutdown", "note.delete", "connection.use", "site.open", "port.stop"] { assert_eq!(place(action, json!({ "items": items(&["Downloads"]), "to": "Documents/a" })), None, "{action}") }
    }

    #[test]
    fn it_never_takes_away_a_confirmation_nor_counts_after_a_text_or_in_a_mode_that_asks() {
        let after = |verdict, mode, heard| verdict_with(verdict, mode, heard, || true);
        assert_eq!(after(Verdict::Ask, Mode::Auto, Source::Names), Verdict::Do);
        assert_eq!(after(Verdict::Ask, Mode::Auto, Source::Texts), Verdict::Ask);
        for mode in [Mode::Manual, Mode::Plan] { assert_eq!(after(Verdict::Ask, mode, Source::Own), Verdict::Ask) }
        for verdict in [Verdict::Confirm, Verdict::Click, Verdict::Press, Verdict::Countdown, Verdict::Never] { assert_eq!(after(verdict, Mode::Auto, Source::Own), verdict) }
    }

    #[test]
    fn it_stays_after_the_island_closes_and_can_be_forgotten() {
        let file = std::env::temp_dir().join(format!("rick-always-{}.json", std::process::id()));
        let opened_again = || { let always = Always::default(); always.restore(file.clone()); always };
        let rule = Rule { action: "file.create".into(), place: "Desktop".into() };
        opened_again().add(vec![rule.clone(), rule.clone()]);
        assert_eq!(opened_again().all(), [rule.clone()]);
        opened_again().forget(&rule);
        assert!(opened_again().all().is_empty());
        std::fs::remove_file(file).unwrap();
    }
}
