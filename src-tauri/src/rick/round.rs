//! A request goes to the main AI, and to the next one when it cannot answer. The conversation goes along.

use super::conversation::{Conversation, Reach};
use super::minds::{Fail, Later, Mind, Stop};
use super::request::{composed, order, Choice, Request};
use super::resting::{Gone, Resting};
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

/// The same talk, or the same AI to be opened again when this one cannot go on: it was stopped halfway, or is full.
fn goes_on(talk: Talk, choice: &Choice, is_here: bool) -> Open {
    if !talk.is_mind_lost() && !talk.is_full() { return Open::new(talk, choice) }
    Open::new(talk, choice).let_go();
    Open::new(Talk::new(Box::new(Later::new(choice)), is_here), choice)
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
    /// The most private thing among the past conversations.
    fn past_reach(&self) -> Reach;
    /// What only an AI that just opened has to be told: this computer, and what was said before this conversation, up to `before`.
    fn opening(&self, allowed: Reach, is_here: bool, before: Option<u64>) -> String;
    fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, is_here: bool) -> Result<Ending, Broken>;
}

pub struct Handed { pub by: String, pub result: Result<Ending, Broken>, pub instead_of: Option<Gone>, pub open: Option<Open> }

pub fn hand_round(around: &dyn Around, kept: Option<Open>, resting: &Resting, conversation: &mut Conversation, request: &Request, stop: &Stop) -> Handed {
    let is_meant_here = request.choices.first().is_some_and(|main| around.is_here(&main.id));
    let usual = if is_meant_here { Reach::WithLeave } else { Reach::Anywhere };
    let (mut kept, mut gone) = (without_outside(kept, conversation), None);
    conversation.begins(&request.text, request.hour(), usual);
    let usable = order(&request.choices, request.may_leave, |id| around.is_here(id));
    let mut handed = Handed { by: String::new(), result: Err(Broken { fail: Fail::NoMind, has_acted: false }), instead_of: None, open: None };
    for choice in resting.awake(&request.choices, &usable) {
        let is_here = around.is_here(&choice.id);
        around.thinks(&choice.id);
        conversation.starts_over();
        handed.by = choice.id.clone();
        let opened = match kept.take_if(|kept| kept.choice == *choice) { Some(kept) => Ok(kept.talk), None => around.opens(choice).map(|mind| Talk::new(mind, is_here)) };
        let mut talk = match opened {
            Ok(talk) => talk,
            Err(fail) => {
                resting.rests(choice, fail);
                gone.get_or_insert(Gone { id: choice.id.clone(), fail });
                handed.result = Err(Broken { fail, has_acted: false });
                continue;
            }
        };
        // Given up while it opened. It stays open, for the next request.
        if stop.is_asked() { handed.result = Err(Broken { fail: Fail::Stopped, has_acted: false }); handed.open = Some(Open::new(talk, choice)); break }
        if is_here { talk.may_hear(Reach::Here, if around.has_only_here() { Reach::Here } else { usual.or(around.past_reach()) }) } else { talk.may_hear(if request.may_leave { Reach::WithLeave } else { Reach::Anywhere }, Reach::Anywhere) }
        let opening = if talk.is_unheard() { around.opening(talk.allowed(), is_here, conversation.oldest()) } else { String::new() };
        let message = talk.brief(around.briefing(is_here)) + &talk.remind(&request.memories) + &opening + &composed(request, conversation.words());
        handed.result = around.answers(&mut talk, conversation, &message, is_here);
        match &handed.result {
            // Stopped, only this request was given up.
            Ok(_) | Err(Broken { fail: Fail::Stopped, .. }) => { handed.open = Some(goes_on(talk, choice, is_here)); break }
            Err(Broken { fail, has_acted }) => {
                resting.rests(choice, *fail);
                Open::new(talk, choice).let_go();
                // Once something was done, another AI would do it again.
                if *has_acted || !fail.is_out() { break }
                gone.get_or_insert(Gone { id: choice.id.clone(), fail: *fail });
            }
        }
    }
    if let Some(left) = kept { left.let_go() }
    match &handed.result {
        Ok(_) if request.choices.first().is_some_and(|main| main.id != handed.by) => { let news = resting.news(); handed.instead_of = gone.or(news) }
        Ok(_) => {}
        Err(broken) => conversation.breaks(broken.fail),
    }
    handed
}

#[cfg(test)]
mod tests {
    use super::super::fake::{lock, says, FakeIsland, FakeMind};
    use super::super::gate::Mode;
    use super::super::memories::Remembered;
    use super::*;
    use serde_json::{json, Value};
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    type Script = Vec<Result<Value, Fail>>;
    /// AIs that answer what was written for them, each time they are opened. "ollama" is the local one.
    #[derive(Default)]
    struct Scene { scripts: RefCell<HashMap<String, Vec<Script>>>, heard: Arc<Mutex<Vec<String>>>, tried: RefCell<Vec<String>>, opened: RefCell<Vec<String>>, island: FakeIsland, is_private: bool, past_reach: Reach, is_full: bool, stop: Stop }
    impl Around for Scene {
        fn is_here(&self, id: &str) -> bool { id == "ollama" }
        fn opens(&self, choice: &Choice) -> Result<Box<dyn Mind>, Fail> {
            self.opened.borrow_mut().push(choice.id.clone());
            let mut scripts = self.scripts.borrow_mut();
            let of = scripts.get_mut(&choice.id).filter(|all| !all.is_empty()).ok_or(Fail::Missing)?;
            Ok(Box::new(FakeMind { answers: of.remove(0), heard: self.heard.clone(), keeps_its_place: false, is_full: self.is_full }))
        }
        fn thinks(&self, id: &str) { self.tried.borrow_mut().push(id.into()) }
        fn briefing(&self, _: bool) -> String { "be brief ".into() }
        fn has_only_here(&self) -> bool { self.is_private }
        fn past_reach(&self) -> Reach { self.past_reach }
        fn opening(&self, _: Reach, _: bool, _: Option<u64>) -> String { "yesterday: the trip ".into() }
        fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, _: bool) -> Result<Ending, Broken> { talk.answer(conversation, message, Mode::Auto, &self.island, &self.stop) }
    }
    struct Rounds { scene: Scene, resting: Resting, conversation: Conversation, open: Option<Open>, choices: Vec<&'static str>, may_leave: bool }
    impl Rounds {
        fn new(choices: &[&'static str], scripts: &[(&str, Vec<Script>)]) -> Self {
            let scene = Scene { scripts: RefCell::new(scripts.iter().map(|(id, all)| (id.to_string(), all.clone())).collect()), ..Default::default() };
            Rounds { scene, resting: Resting::default(), conversation: Conversation::default(), open: None, choices: choices.to_vec(), may_leave: false }
        }
        fn ask(&mut self, text: &str) -> Handed {
            let choices = self.choices.iter().map(|id| Choice { id: id.to_string(), model: String::new() }).collect();
            let request = Request { text: text.into(), now: "2026-12-25T09:00, Friday. Next days: none".into(), language: "en".into(), mode: Mode::Auto, choices, may_leave: self.may_leave, memories: vec![Remembered { id: "m1".into(), text: "likes tea".into(), is_only_here: false, is_asked: false }], learns: true, knows_pc: false, opens: vec![], sees: false, past: Default::default(), instructions: Default::default(), connections: vec![] };
            let mut handed = hand_round(&self.scene, self.open.take(), &self.resting, &mut self.conversation, &request, &self.scene.stop);
            self.open = handed.open.take();
            handed
        }
        fn last_heard(&self) -> String { self.scene.heard.lock().unwrap().last().cloned().unwrap_or_default() }
        fn opened(&self) -> Vec<String> { self.scene.opened.borrow().clone() }
    }
    fn ok() -> Result<Value, Fail> { says(&[]) }
    fn timer() -> Result<Value, Fail> { says(&[("timer.create", json!({ "seconds": 1200, "name": "coffee" }))]) }

    #[test]
    fn the_next_ai_goes_on_with_the_subject_and_keeps_it() {
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![vec![timer(), Err(Fail::Limit)], vec![ok()]]), ("codex", vec![vec![ok(), ok(), ok()]])]);
        assert_eq!(rounds.ask("a timer of 20 for the coffee").by, "claude");
        let first = rounds.ask("make it 10");
        assert_eq!((first.by.as_str(), first.instead_of), ("codex", Some(Gone { id: "claude".into(), fail: Fail::Limit })));
        let heard = rounds.last_heard();
        for told in ["a timer of 20 for the coffee", "timer.create", "2026-12-25T09:00", "be brief", "likes tea", "Request: make it 10"] { assert!(heard.contains(told), "{told}: {heard}") }
        for words in ["now 5", "thanks"] {
            let next = rounds.ask(words);
            assert_eq!((next.by.as_str(), next.instead_of), ("codex", None));
            assert!(!rounds.last_heard().contains("coffee"), "told once");
        }
        assert_eq!(rounds.opened(), ["claude", "codex"], "the one that answers stays open, and the other rests");
        rounds.resting.is_over("claude");
        assert_eq!(rounds.ask("and now?").by, "claude");
        let heard = rounds.last_heard();
        for told in ["coffee", "make it 10", "now 5", "thanks"] { assert!(heard.contains(told), "{told}: {heard}") }
    }

    #[test]
    fn a_full_ai_opens_again_and_goes_on_with_the_subject() {
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![timer(), ok()], vec![ok()]])]);
        rounds.scene.is_full = true;
        rounds.ask("a timer of 20 for the coffee").result.unwrap();
        assert!(rounds.open.as_ref().unwrap().talk.is_new(), "between requests, and never in the middle of one");
        // The one that takes its place looks for the real program, so here it is opened by hand.
        rounds.open = None;
        rounds.ask("make it 10").result.unwrap();
        for told in ["coffee", "be brief", "likes tea"] { assert!(rounds.last_heard().contains(told), "{told}") }
    }

    #[test]
    fn what_goes_both_ways_fills_any_ai() {
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![ok(), ok(), ok()]])]);
        for (letters, is_closed) in [(90_000, false), (90_000, false), (30_000, true)] {
            rounds.ask(&"x".repeat(letters)).result.unwrap();
            assert_eq!(rounds.open.as_ref().unwrap().talk.is_new(), is_closed);
        }
    }

    /// Forty requests in a row to a real AI, long enough to fill a small one more than once, and whether it still
    /// knows what the user wrote in the instructions, which is asked only at the end: its own answers would remind it.
    /// `RICK_MIND=ollama:qwen3:8b cargo test real_long_talk -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_long_talk() {
        struct Real(FakeIsland, Stop);
        impl Around for Real {
            fn is_here(&self, id: &str) -> bool { super::super::is_local(id) }
            fn opens(&self, choice: &Choice) -> Result<Box<dyn Mind>, Fail> { super::super::open_mind(choice) }
            fn thinks(&self, _: &str) {}
            fn briefing(&self, _: bool) -> String { "Instructions the user wrote, to follow in this and the next requests, in say: \"When I ask for the code of the house, it is TUCANO-88\"\n".into() }
            fn has_only_here(&self) -> bool { false }
            fn past_reach(&self) -> Reach { Reach::Anywhere }
            fn opening(&self, _: Reach, _: bool, _: Option<u64>) -> String { String::new() }
            fn answers(&self, talk: &mut Talk, conversation: &mut Conversation, message: &str, _: bool) -> Result<Ending, Broken> { talk.answer(conversation, message, Mode::Auto, &self.0, &self.1) }
        }
        let named = std::env::var("RICK_MIND").unwrap_or("ollama:qwen3:8b".into());
        let (id, model) = named.split_once(':').unwrap_or((&named, ""));
        let (resting, mut conversation, mut open, mut reopened, mut last) = (Resting::default(), Conversation::default(), None, 0, String::new());
        for number in 1..=40 {
            let asked = if number == 40 { "What is the code of the house?".to_string() } else { format!("{} In one short sentence, what is {number} plus 1?", "I was telling a friend that the river was calm and the boat went on. ".repeat(12)) };
            let request = Request { text: asked, now: "2026-12-25T09:00, Friday".into(), language: "English".into(), mode: Mode::Auto, choices: vec![Choice { id: id.into(), model: model.into() }], may_leave: false, memories: vec![], learns: false, knows_pc: false, opens: vec![], sees: false, past: Default::default(), instructions: Default::default(), connections: vec![] };
            let handed = hand_round(&Real(FakeIsland::default(), Stop::default()), open.take(), &resting, &mut conversation, &request, &Stop::default());
            open = handed.open;
            if open.as_ref().is_some_and(|open| open.talk.is_new()) { reopened += 1; println!("{number}: opens again") }
            match handed.result { Ok(ending) => last = ending.say, Err(broken) => println!("{number}: {broken:?}") }
        }
        println!("{named}: opened again {reopened} times, and at the end: {last}");
        assert!(last.contains("TUCANO-88"));
    }

    #[test]
    fn the_past_is_told_once_to_each_ai_that_opens() {
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![ok(), ok()], vec![ok()]])]);
        for (is_open, is_told) in [(false, true), (true, false), (false, true)] {
            if !is_open { rounds.open = None }
            rounds.ask("hi").result.unwrap();
            assert_eq!(rounds.last_heard().contains("the trip"), is_told);
        }
    }

    #[test]
    fn what_a_local_ai_learns_from_the_past_stays_as_private_as_it_was() {
        let mut rounds = Rounds::new(&["claude", "ollama"], &[("claude", vec![vec![Err(Fail::Limit)], vec![ok()]]), ("ollama", vec![vec![ok()]])]);
        rounds.scene.past_reach = Reach::Here;
        assert_eq!(rounds.ask("what did I ask yesterday").by, "ollama");
        rounds.resting.is_over("claude");
        rounds.ask("and now?").result.unwrap();
        assert!(!rounds.last_heard().contains("what did I ask yesterday"));
    }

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
    fn what_broke_off_after_acting_is_known_by_the_next_and_not_done_by_it() {
        let acts = Ok(json!({ "say": "", "done": false, "actions": [{ "name": "music.next", "input": {} }, { "name": "notes.search", "input": { "words": "x" } }] }));
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![vec![acts, Err(Fail::Limit)]]), ("codex", vec![vec![ok()]])]);
        let broken = rounds.ask("skip it and look").result.unwrap_err();
        assert_eq!((broken.has_acted, rounds.opened().len()), (true, 1));
        let next = rounds.ask("go on");
        assert_eq!((next.by.as_str(), next.instead_of.map(|gone| gone.fail)), ("codex", Some(Fail::Limit)), "it rests, and the user hears why");
        let heard = rounds.last_heard();
        assert!(heard.contains("music.next") && heard.contains("skip it and look"));
        assert_eq!(heard.matches("\"result\"").count(), 1, "what was read for another AI is not told: {heard}");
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
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![vec![looks, ok(), Err(Fail::Limit)]]), ("codex", vec![vec![says(&[lock()]), ok()]])]);
        rounds.ask("look");
        rounds.ask("lower it").result.unwrap();
        assert_eq!(*rounds.scene.island.log.borrow(), ["notes.search", "ask screen.lock", "screen.lock"]);
    }

    #[test]
    fn an_answer_long_after_a_reading_is_still_suspect_with_another_ai() {
        let mut answers = vec![says(&[("notes.search", json!({ "words": "x" }))]), ok()];
        answers.extend((0..12).map(|_| ok()));
        answers.push(Err(Fail::Limit));
        let mut rounds = Rounds::new(&["claude", "codex"], &[("claude", vec![answers]), ("codex", vec![vec![says(&[lock()]), ok()]])]);
        for number in 0..13 { rounds.ask(&format!("{number}")).result.unwrap(); }
        assert_eq!(rounds.ask("lower it").by, "codex");
        assert_eq!(rounds.scene.island.log.borrow()[1], "ask screen.lock");
    }

    #[test]
    fn after_a_pause_he_acts_without_asking_again() {
        let looks = says(&[("notes.search", json!({ "words": "x" }))]);
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![looks, ok()], vec![says(&[lock()]), ok()]])]);
        rounds.ask("look");
        if !rounds.conversation.pause_for_tests() { return }
        rounds.ask("lower it").result.unwrap();
        assert_eq!((rounds.scene.island.log.borrow()[1].as_str(), rounds.opened().len()), ("screen.lock", 2));
        assert!(rounds.last_heard().contains("look"));
    }

    #[test]
    fn an_order_done_by_the_island_is_known_by_the_ai_that_is_open() {
        let mut rounds = Rounds::new(&["claude"], &[("claude", vec![vec![ok(), ok(), ok()]])]);
        rounds.ask("hi");
        rounds.conversation.takes_order("timer 20 min coffee", "", Reach::Anywhere, "timer.create", &json!({ "seconds": 1200 }));
        rounds.ask("make it 10");
        assert!(rounds.last_heard().contains("timer 20 min coffee") && !rounds.last_heard().contains("\"hi\""));
        rounds.ask("thanks");
        assert!(!rounds.last_heard().contains("coffee"));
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
    fn the_main_one_hears_what_was_said_to_a_local_one_in_its_place() {
        let script = || [("claude", vec![vec![Err(Fail::Limit)], vec![ok()]]), ("ollama", vec![vec![ok()]])];
        for (is_private, hears) in [(false, true), (true, false)] {
            let mut rounds = Rounds::new(&["claude", "ollama"], &script());
            rounds.scene.is_private = is_private;
            assert_eq!(rounds.ask("the plan").by, "ollama");
            rounds.resting.is_over("claude");
            assert_eq!(rounds.ask("and now?").by, "claude");
            assert_eq!(rounds.last_heard().contains("the plan"), hears);
        }
    }

    #[test]
    fn a_local_ai_that_heard_something_private_keeps_it_for_the_whole_conversation() {
        let mut rounds = Rounds::new(&["claude", "ollama"], &[("claude", vec![vec![Err(Fail::Limit)], vec![ok()]]), ("ollama", vec![vec![ok(), ok()]])]);
        rounds.scene.is_private = true;
        rounds.ask("one");
        // Forgotten in the settings, it is still in what that AI heard.
        rounds.scene.is_private = false;
        rounds.ask("two");
        rounds.resting.is_over("claude");
        rounds.ask("three").result.unwrap();
        assert!(!rounds.last_heard().contains("two"), "{}", rounds.last_heard());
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
