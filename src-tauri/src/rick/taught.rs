//! What the user calls each program and site: "CS" is Counter-Strike 2. The page keeps the list and sends it with a request.
//! It only trades one name for another: what is opened is still looked for in the lists of this side.

use super::actions::same_name;
use super::catalog::Wanted;
use serde_json::Value;

#[derive(serde::Deserialize, Clone, Debug)]
pub struct Taught { pub name: String, pub opens: String }

pub fn meant<'a>(taught: &'a [Taught], asked: &str) -> Option<&'a str> { taught.iter().find(|one| same_name(&one.name, asked)).map(|one| one.opens.as_str()) }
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
        let taught = [Taught { name: "cs".into(), opens: "Counter-Strike 2".into() }, Taught { name: "serviço".into(), opens: "Trello".into() }];
        assert_eq!(["CS", "Servico", "c s", "outro", ""].map(|asked| meant(&taught, asked)), [Some("Counter-Strike 2"), Some("Trello"), Some("Counter-Strike 2"), None, None]);
    }
}
