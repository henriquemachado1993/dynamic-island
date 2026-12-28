//! What the user calls each program and site: "CS" is Counter-Strike 2. The page keeps the list and sends it with a request.
//! One the user told wins over everything. One he learned by himself gives way to a program with that very name, which may
//! have been installed later. It only trades one name for another: what is opened is still looked for in the lists of this side.

use super::actions::{is_program, same_name};
use super::catalog::Wanted;
use serde_json::Value;

#[derive(serde::Deserialize, Clone, Debug)]
pub struct Taught { pub name: String, pub opens: String, #[serde(default, rename = "isTold")] pub is_told: bool }

pub fn meant<'a>(taught: &'a [Taught], asked: &str) -> Option<&'a str> { meant_when(taught, asked, || is_program(asked)) }
fn meant_when<'a>(taught: &'a [Taught], asked: &str, is_here: impl FnOnce() -> bool) -> Option<&'a str> {
    taught.iter().find(|one| same_name(&one.name, asked)).filter(|one| one.is_told || !is_here()).map(|one| one.opens.as_str())
}
/// The input of an action of an AI, which only heard the name of the user.
pub fn input_meant(taught: &[Taught], wanted: &Wanted) -> Value {
    let mut input = wanted.input.clone();
    if wanted.action.name == "program.open" { if let Some(opens) = input["name"].as_str().and_then(|asked| meant(taught, asked)) { input["name"] = opens.into() } }
    input
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_of_the_user_wins_however_it_is_written() {
        let taught = [Taught { name: "cs".into(), opens: "Counter-Strike 2".into(), is_told: true }, Taught { name: "serviço".into(), opens: "Trello".into(), is_told: true }];
        let learned = [Taught { name: "fortnite".into(), opens: "Epic Games Launcher".into(), is_told: false }];
        assert_eq!(meant_when(&learned, "Fortnite", || false), Some("Epic Games Launcher"));
        assert_eq!(meant_when(&learned, "Fortnite", || true), None, "installed later");
        assert_eq!(meant_when(&taught, "cs", || true), Some("Counter-Strike 2"), "the user said so");
        assert_eq!(["CS", "Servico", "c s", "outro", ""].map(|asked| meant(&taught, asked)), [Some("Counter-Strike 2"), Some("Trello"), Some("Counter-Strike 2"), None, None]);
    }
}
