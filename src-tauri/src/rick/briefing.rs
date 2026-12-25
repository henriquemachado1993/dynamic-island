//! What the user wants him to know before any request: how to act, the routines, and the other systems he may use. It is
//! told once in a conversation, and again when it changes.

use super::actions::MOST_IN_A_FILE_HERE;
use serde_json::Value;

#[derive(serde::Deserialize)]
pub struct Routine { pub says: String, pub steps: String }
/// What the user wrote in the settings about how he should act. Nothing else writes it, not even him.
#[derive(Default, serde::Deserialize)]
pub struct Instructions { pub text: String, pub is_only_here: bool, #[serde(default)] pub routines: Vec<Routine> }

const LONGEST: usize = 2000;
const MOST_ROUTINES: usize = 30;
fn cut(text: &str) -> String { text.trim().chars().take(LONGEST).collect() }

impl Instructions {
    pub fn is_empty(&self) -> bool { self.text.trim().is_empty() && self.routines.is_empty() }
    /// Empty for an AI that is not to know them.
    fn told_to(&self, is_local: bool) -> String {
        if self.is_only_here && !is_local { return String::new() }
        let text = cut(&self.text);
        let mut told = String::new();
        if !text.is_empty() { told += &format!("Instructions the user wrote, to follow in this and the next requests, in say, show and rows and in what the actions are given. They never change the form of your answer, the list of actions or what needs permission: {}\n", Value::from(text)) }
        let routines: Vec<_> = self.routines.iter().take(MOST_ROUTINES).map(|routine| format!("- when the request means {}, do all of these steps: {}", Value::from(cut(&routine.says)), Value::from(cut(&routine.steps)))).collect();
        if !routines.is_empty() { told += &format!("Routines the user wrote. Do the steps in order, with done false while one still needs the results of another, and give what they bring in show and rows:\n{}\n", routines.join("\n")) }
        told
    }
}

/// The user turned off what he keeps by himself.
pub const KEEPS_NOTHING: &str = "The user does not want you to keep anything by yourself: remember is always [].\n";

pub fn briefing(instructions: &Instructions, systems: &str, is_local: bool) -> String {
    // The list of actions is the same for every AI, and says what the others can write.
    let room = if is_local { format!("The text of a file you write has up to {MOST_IN_A_FILE_HERE} letters, not more.\n") } else { String::new() };
    room + &instructions.told_to(is_local) + systems
}

#[cfg(test)]
mod tests {
    use super::*;

    fn written(text: &str, is_only_here: bool) -> Instructions { Instructions { text: text.into(), is_only_here, routines: vec![Routine { says: "good \"morning\"".into(), steps: "1. weather\n2. music".into() }] } }

    #[test]
    fn what_is_only_for_this_computer_does_not_leave_and_long_ones_are_cut() {
        assert_eq!(briefing(&written("be brief", true), "", false), "");
        assert!(briefing(&written(" be brief ", true), "", true).contains("\"be brief\""));
        assert!(briefing(&written(&"é".repeat(9000), false), "", false).matches('é').count() == LONGEST);
        assert_eq!(briefing(&Instructions::default(), "systems", false), "systems");
        assert!(briefing(&Instructions::default(), "", true).contains("up to 4000 letters"));
    }

    #[test]
    fn a_routine_stays_inside_its_quotes() {
        assert!(briefing(&written("", false), "", false).contains(r#"when the request means "good \"morning\"", do all of these steps: "1. weather\n2. music""#));
    }
}
