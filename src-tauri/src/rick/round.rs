//! A request goes to the main AI, and to the next one when it cannot answer. The conversation goes along.

use super::conversation::{Conversation, Reach};
use super::minds::{Fail, Later, Mind, Stop};
use super::request::{composed, order, Choice, Request};
use super::turn::{Broken, Ending, Talk};
use std::time::Instant;

/// The AI left open after a request, because starting it is most of the wait.
pub struct Open { pub talk: Talk, pub choice: Choice, pub used: Instant }
impl Open {
    pub fn new(talk: Talk, choice: &Choice) -> Self { Open { talk, choice: choice.clone(), used: Instant::now() } }
    /// Its program takes a moment to end, and nobody has to wait for that.
    pub fn let_go(self) { std::thread::spawn(move || drop(self)); }
}

/// After a pause, one that read something from outside closes: the conversation goes on without that.
pub fn without_outside(kept: Option<Open>, conversation: &Conversation) -> Option<Open> {
    match kept { Some(open) if conversation.is_after_pause() && open.talk.has_heard_outside() => { open.let_go(); None } kept => kept }
}

/// What is around the request. The tests have one of their own.
pub trait Around {
    fn is_here(&self, id: &str) -> bool;
    fn opens(&self, choice: &Choice) -> Result<Box<dyn Mind>, Fail>;
    /// This one is trying now.
    fn thinks(&self, id: &str);
    fn briefing(&self, is_here: bool) -> String;
    /// Whether a local AI hears something marked to stay on this computer.
    fn has_only_here(&self) -> bool;
    fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, is_here: bool) -> Result<Ending, Broken>;
}

/// Who did not answer, and why.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Gone { pub id: String, pub fail: Fail }

pub struct Handed { pub by: String, pub result: Result<Ending, Broken>, pub instead_of: Option<Gone>, pub open: Option<Open> }

pub fn hand_round(around: &dyn Around, kept: Option<Open>, conversation: &mut Conversation, request: &Request, stop: &Stop) -> Handed {
    let is_meant_here = request.choices.first().is_some_and(|main| around.is_here(&main.id));
    let usual = if is_meant_here { Reach::WithLeave } else { Reach::Anywhere };
    let (mut kept, mut gone) = (without_outside(kept, conversation), None);
    conversation.begins(&request.text, request.hour(), usual);
    let usable = order(&request.choices, request.may_leave, |id| around.is_here(id));
    let mut handed = Handed { by: String::new(), result: Err(Broken { fail: Fail::NoMind, has_acted: false }), instead_of: None, open: None };
    for choice in usable {
        let is_here = around.is_here(&choice.id);
        around.thinks(&choice.id);
        conversation.starts_over();
        handed.by = choice.id.clone();
        let opened = match kept.take_if(|kept| kept.choice == *choice) { Some(kept) => Ok(kept.talk), None => around.opens(choice).map(|mind| Talk::new(mind, is_here)) };
        let mut talk = match opened {
            Ok(talk) => talk,
            Err(fail) => {
                gone.get_or_insert(Gone { id: choice.id.clone(), fail });
                handed.result = Err(Broken { fail, has_acted: false });
                continue;
            }
        };
        // Given up while it opened. It stays open, for the next request.
        if stop.is_asked() { handed.result = Err(Broken { fail: Fail::Stopped, has_acted: false }); handed.open = Some(Open::new(talk, choice)); break }
        if is_here { talk.may_hear(Reach::Here, if around.has_only_here() { Reach::Here } else { usual }) } else { talk.may_hear(if request.may_leave { Reach::WithLeave } else { Reach::Anywhere }, Reach::Anywhere) }
        let message = talk.brief(around.briefing(is_here)) + &composed(request, conversation.words(), is_here);
        handed.result = around.answers(&mut talk, conversation, &message, is_here);
        match &handed.result {
            Ok(_) => { handed.open = Some(Open::new(talk, choice)); break }
            // Only this request was given up. The same AI goes on, in another program if this one cannot.
            Err(Broken { fail: Fail::Stopped, .. }) => {
                let next = if talk.is_mind_lost() { Open::new(talk, choice).let_go(); Talk::new(Box::new(Later::new(choice)), is_here) } else { talk };
                handed.open = Some(Open::new(next, choice));
                break;
            }
            Err(Broken { fail, has_acted }) => {
                Open::new(talk, choice).let_go();
                // Once something was done, another AI would do it again.
                if *has_acted || !fail.is_out() { break }
                gone.get_or_insert(Gone { id: choice.id.clone(), fail: *fail });
            }
        }
    }
    if let Some(left) = kept { left.let_go() }
    match &handed.result {
        Ok(_) if request.choices.first().is_some_and(|main| main.id != handed.by) => handed.instead_of = gone,
        Ok(_) => {}
        Err(broken) => conversation.breaks(broken.fail),
    }
    handed
}

#[cfg(test)]
mod tests {
    use super::super::fake::{says, volume, FakeIsland, FakeMind};
    use super::super::gate::Mode;
    use super::super::request::Remembered;
    use super::*;
    use serde_json::{json, Value};
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    type Script = Vec<Result<Value, Fail>>;
    /// AIs that answer what was written for them, each time they are opened. "ollama" is the local one.
    #[derive(Default)]
    struct Scene { scripts: RefCell<HashMap<String, Vec<Script>>>, heard: Arc<Mutex<Vec<String>>>, tried: RefCell<Vec<String>>, opened: RefCell<Vec<String>>, island: FakeIsland, is_private: bool, stop: Stop }
    impl Around for Scene {
        fn is_here(&self, id: &str) -> bool { id == "ollama" }
        fn opens(&self, choice: &Choice) -> Result<Box<dyn Mind>, Fail> {
            self.opened.borrow_mut().push(choice.id.clone());
            let mut scripts = self.scripts.borrow_mut();
            let of = scripts.get_mut(&choice.id).filter(|all| !all.is_empty()).ok_or(Fail::Missing)?;
            Ok(Box::new(FakeMind { answers: of.remove(0), heard: self.heard.clone(), keeps_its_place: false }))
        }
        fn thinks(&self, id: &str) { self.tried.borrow_mut().push(id.into()) }
        fn briefing(&self, _: bool) -> String { "be brief ".into() }
        fn has_only_here(&self) -> bool { self.is_private }
        fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, _: bool) -> Result<Ending, Broken> { talk.answer(conversation, message, Mode::Auto, &self.island, &self.stop) }
    }
    struct Rounds { scene: Scene, conversation: Conversation, open: Option<Open>, choices: Vec<&'static str>, may_leave: bool }
    impl Rounds {
        fn new(choices: &[&'static str], scripts: &[(&str, Vec<Script>)]) -> Self {
            let scene = Scene { scripts: RefCell::new(scripts.iter().map(|(id, all)| (id.to_string(), all.clone())).collect()), ..Default::default() };
            Rounds { scene, conversation: Conversation::default(), open: None, choices: choices.to_vec(), may_leave: false }
        }
        fn ask(&mut self, text: &str) -> Handed {
            let choices = self.choices.iter().map(|id| Choice { id: id.to_string(), model: String::new() }).collect();
            let request = Request { text: text.into(), now: "2026-12-25T09:00, Friday. Next days: none".into(), language: "en".into(), mode: Mode::Auto, choices, may_leave: self.may_leave, memories: Vec::<Remembered>::new(), instructions: Default::default(), connections: vec![] };
            let mut handed = hand_round(&self.scene, self.open.take(), &mut self.conversation, &request, &self.scene.stop);
            self.open = handed.open.take();
            handed
        }
        fn last_heard(&self) -> String { self.scene.heard.lock().unwrap().last().cloned().unwrap_or_default() }
        fn opened(&self) -> Vec<String> { self.scene.opened.borrow().clone() }
    }
    fn ok() -> Result<Value, Fail> { says(&[]) }
    fn timer() -> Result<Value, Fail> { says(&[("timer.create", json!({ "seconds": 1200, "name": "coffee" }))]) }

    #[test]
    fn a_failure_forgets_nothing() {
        for fail in [Fail::Slow, Fail::Format, Fail::Offline, Fail::Meddled] {
            let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![timer(), Err(fail)], vec![ok()]])]);
            rounds.ask("a timer of 20");
            assert_eq!(rounds.ask("make it 10").result.unwrap_err().fail, fail);
            assert!(rounds.open.is_none());
            rounds.ask("try again").result.unwrap();
            let heard = rounds.last_heard();
            for told in ["a timer of 20", "make it 10", "broke off"] { assert!(heard.contains(told), "{told}: {heard}") }
        }
    }

    #[test]
    fn a_request_taken_over_is_whole_and_only_its_own() {
        let looks = says(&[("notes.search", json!({ "words": "from-claude" }))]);
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![vec![looks.clone(), looks, Err(Fail::Offline)]]), ("codex", vec![vec![ok(), ok()]])]);
        rounds.scene.island.added = RefCell::new(vec!["only to 20"]);
        assert_eq!(rounds.ask("lower it").by, "codex");
        let heard = rounds.last_heard();
        assert!(heard.contains("Request: lower it only to 20") && !heard.contains("from-claude") && !heard.contains("Results of"), "{heard}");
    }

    #[test]
    fn what_was_read_stays_suspect_with_another_ai() {
        let looks = says(&[("notes.search", json!({ "words": "x" }))]);
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![vec![looks, ok(), Err(Fail::Limit)]]), ("codex", vec![vec![says(&[volume()]), ok()]])]);
        rounds.ask("look");
        rounds.ask("lower it").result.unwrap();
        assert_eq!(*rounds.scene.island.log.borrow(), ["notes.search", "ask volume.set", "volume.set"]);
    }

    #[test]
    fn an_answer_long_after_a_reading_is_still_suspect_with_another_ai() {
        let mut answers = vec![says(&[("notes.search", json!({ "words": "x" }))]), ok()];
        answers.extend((0..12).map(|_| ok()));
        answers.push(Err(Fail::Limit));
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![answers]), ("codex", vec![vec![says(&[volume()]), ok()]])]);
        for number in 0..13 { rounds.ask(&format!("{number}")).result.unwrap(); }
        assert_eq!(rounds.ask("lower it").by, "codex");
        assert_eq!(rounds.scene.island.log.borrow()[1], "ask volume.set");
    }

    #[test]
    fn after_a_pause_he_acts_without_asking_again() {
        let looks = says(&[("notes.search", json!({ "words": "x" }))]);
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![looks, ok()], vec![says(&[volume()]), ok()]])]);
        rounds.ask("look");
        if !rounds.conversation.pause_for_tests() { return }
        rounds.ask("lower it").result.unwrap();
        assert_eq!((rounds.scene.island.log.borrow()[1].as_str(), rounds.opened().len()), ("volume.set", 2));
        assert!(rounds.last_heard().contains("look"));
    }

    #[test]
    fn what_a_local_ai_was_told_leaves_only_as_the_user_allowed() {
        for (is_private, may_leave, leaves) in [(false, false, false), (false, true, true), (true, true, false)] {
            let mut rounds = Rounds::new(&["ollama"], &[("ollama", vec![vec![ok()]]), ("claude", vec![vec![ok()]])]);
            rounds.scene.is_private = is_private;
            rounds.may_leave = may_leave;
            rounds.ask("the plan");
            rounds.choices = vec!["claude"];
            rounds.ask("and now?").result.unwrap();
            assert_eq!(rounds.last_heard().contains("the plan"), leaves, "{is_private} {may_leave}");
        }
    }

    #[test]
    fn a_main_one_that_is_signed_out_does_not_close_the_other() {
        let mut rounds = Rounds::new(&["claude", "codex"], &[("codex", vec![vec![ok(), ok()]])]);
        for words in ["one", "two"] { assert_eq!(rounds.ask(words).instead_of.unwrap().fail, Fail::Missing) }
        assert_eq!(rounds.opened(), ["claude", "codex", "claude"]);
    }

    #[test]
    fn a_request_given_up_is_still_part_of_the_conversation() {
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![ok()]])]);
        rounds.scene.stop.ask();
        assert_eq!(rounds.ask("a timer of 5").result.unwrap_err().fail, Fail::Stopped);
        rounds.scene.stop = Stop::default();
        rounds.ask("make it 10").result.unwrap();
        assert!(rounds.last_heard().contains("a timer of 5") && rounds.opened().len() == 1);
    }
}
