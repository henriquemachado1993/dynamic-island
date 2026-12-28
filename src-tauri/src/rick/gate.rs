//! The only door to doing something: how much the user wants to be asked, and what each kind of action needs in each mode.

use super::catalog::{Action, Kind, Source};
use serde_json::Value;

#[derive(Clone, Copy, PartialEq, Debug, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Does what is easy to undo and asks for the rest.
    Auto,
    Manual,
    /// As `Auto`, and files are made and moved without asking. Reading and deleting them still ask.
    Files,
    /// Shows every step first, and one yes starts them.
    Plan,
    /// Asks only before deleting and running a script, and scripts exist only here. Never comes from the page: it is turned on apart and lasts some minutes (`Free`).
    #[serde(skip)]
    Free,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Verdict {
    Do,
    Ask,
    /// A click on a button that says what will be deleted. A yes to other things never counts for it.
    Confirm,
    /// A click too, on a button that says that a script will run.
    Click,
    /// A click too, on a button that says what will be pressed in the window of the user.
    Press,
    /// Starts by itself after some seconds, unless the user says no.
    Countdown,
    Never,
}

/// `heard`: the least trusted thing in this conversation. Whoever wrote it may be the one giving the orders.
pub fn verdict(mode: Mode, kind: Kind, heard: Source) -> Verdict {
    let is_suspect = heard == Source::Texts;
    match (kind, mode) {
        (Kind::See, _) => Verdict::Do,
        (Kind::Run, Mode::Free) => Verdict::Click,
        (Kind::Run, _) => Verdict::Never,
        (Kind::Delete, _) => Verdict::Confirm,
        (Kind::Press, _) => Verdict::Press,
        (Kind::Power, Mode::Free) if !is_suspect => Verdict::Countdown,
        (Kind::Power, _) => Verdict::Ask,
        // A text may hide the order, so the user hears of it first and has some seconds to say no.
        (_, Mode::Free) if is_suspect => Verdict::Countdown,
        (_, Mode::Free) => Verdict::Do,
        _ if is_suspect => Verdict::Ask,
        (Kind::Do, Mode::Auto | Mode::Files) | (Kind::File, Mode::Files) => Verdict::Do,
        _ => Verdict::Ask,
    }
}

/// The worst an order hidden in a text could do with these is a nuisance that is seen at once, and none of them carries
/// what was read to whoever wrote it, so a reading does not make them ask. The microphone is not here: turned on, it hears.
const HARMLESS: &[&str] = &[
    "timer.create", "pomodoro.start", "stopwatch.start", "volume.set", "sound.mute", "brightness.set", "music.play", "music.next", "music.previous", "awake.switch",
    "tab.open", "theme.set", "city.add", "city.main", "city.remove", "messages.read", "agent.open", "github.open", "github.read", "github.rerun",
    // A page only takes whoever clicks it to another page: what does more is of the kind `Press`.
    "screen.click",
    "timer.change", "reminder.putoff", "reminder.reopen", "note.change", "note.pin", "sound.output", "app.volume", "speed.test", "power.plan", "model.free",
];

pub fn verdict_for(mode: Mode, name: &str, kind: Kind, heard: Source) -> Verdict {
    match name {
        // What is remembered for good would keep a hidden order for good too.
        "memory.keep" if heard > Source::Own => Verdict::Never,
        // An address can carry what was read to whoever owns the site. One with only the words of the user does not (`permitted`).
        "site.open" if heard > Source::Own => Verdict::Ask,
        // What is in a file goes to the AI, and no undo brings it back.
        "file.read" if mode == Mode::Free && heard == Source::Texts => Verdict::Ask,
        _ if HARMLESS.contains(&name) => verdict(mode, kind, Source::Own),
        _ => verdict(mode, kind, heard),
    }
}

/// What a browser opens, and may run scripts or call an address by itself.
const PAGES: &[&str] = &["html", "htm", "xhtml", "xht", "shtml", "mht", "mhtml", "svg", "xml"];
/// Opening it can carry what was read in a text to anyone, even when he wrote the page himself.
pub fn opens_a_page(name: &str, input: &Value) -> bool {
    let kind = input["path"].as_str().and_then(|path| path.trim().rsplit_once('.')).map(|(_, kind)| kind.to_lowercase());
    name == "file.open" && kind.is_some_and(|kind| PAGES.contains(&kind.as_str()))
}

/// What an action counts as here. `place` is the other system it happens in, and `is_direct` that the user let him do
/// it there without asking. `brings`: the AI has to hear the result before it can answer.
#[derive(Clone, Debug, PartialEq)]
pub struct Nature { pub kind: Kind, pub source: Source, pub place: Option<String>, pub is_direct: bool, pub brings: bool }
impl Nature {
    pub fn of(action: &Action) -> Self { Nature { kind: action.kind, source: action.source, place: None, is_direct: false, brings: action.brings_something() } }
}

/// For what is done in another system. To act there he almost always looks there first, so what was heard from it does not
/// hold back what the user let him do. What was heard anywhere else does (`elsewhere`).
pub fn verdict_there(mode: Mode, nature: &Nature, heard: Source, elsewhere: Source) -> Verdict {
    match nature.kind {
        // Even looking sends something there.
        Kind::See if elsewhere == Source::Texts => Verdict::Ask,
        // What is written there does not come back either, so without limits it asks, but only for what was read elsewhere.
        Kind::Do | Kind::File | Kind::Sensitive if mode == Mode::Free => if elsewhere == Source::Texts { Verdict::Ask } else { Verdict::Do },
        Kind::Delete if nature.is_direct && verdict(mode, Kind::Do, elsewhere) == Verdict::Do => Verdict::Do,
        Kind::Do if nature.is_direct => verdict(mode, Kind::Do, elsewhere),
        kind => verdict(mode, kind, heard),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEARD: [Source; 3] = [Source::Own, Source::Names, Source::Texts];

    #[test]
    fn deleting_is_confirmed_in_every_mode() {
        for mode in [Mode::Auto, Mode::Manual, Mode::Files, Mode::Plan, Mode::Free] {
            for heard in HEARD { assert_eq!(verdict(mode, Kind::Delete, heard), Verdict::Confirm, "{mode:?}") }
        }
    }

    #[test]
    fn without_limits_only_deleting_and_running_wait_for_a_click() {
        for kind in [Kind::See, Kind::Do, Kind::File, Kind::Sensitive] {
            for heard in [Source::Own, Source::Names] { assert_eq!(verdict(Mode::Free, kind, heard), Verdict::Do, "{kind:?}") }
        }
        for heard in HEARD {
            assert_eq!(verdict(Mode::Free, Kind::Run, heard), Verdict::Click);
            for mode in [Mode::Auto, Mode::Manual, Mode::Files, Mode::Plan] { assert_eq!(verdict(mode, Kind::Run, heard), Verdict::Never, "{mode:?}") }
        }
    }

    #[test]
    fn what_buys_or_sends_waits_for_a_click_in_every_mode() {
        for mode in [Mode::Auto, Mode::Manual, Mode::Files, Mode::Plan, Mode::Free] {
            for heard in HEARD { assert_eq!(verdict_for(mode, "screen.click", Kind::Press, heard), Verdict::Press, "{mode:?}") }
        }
    }

    #[test]
    fn without_limits_an_order_that_may_be_of_a_text_leaves_time_to_say_no() {
        let after = |name, kind| verdict_for(Mode::Free, name, kind, Source::Texts);
        for (name, kind) in [("file.move", Kind::File), ("file.create", Kind::File), ("program.open", Kind::Do), ("program.close", Kind::Do), ("radio.switch", Kind::Sensitive)] { assert_eq!(after(name, kind), Verdict::Countdown, "{name}") }
        for name in ["volume.set", "music.play", "screen.click"] { assert_eq!(after(name, Kind::Do), Verdict::Do, "{name}") }
        assert_eq!(after("file.read", Kind::Sensitive), Verdict::Ask);
        assert_eq!(verdict_for(Mode::Free, "file.read", Kind::Sensitive, Source::Names), Verdict::Do);
    }

    #[test]
    fn without_limits_what_was_read_elsewhere_is_not_written_in_another_system_unasked() {
        let nature = |is_direct| Nature { kind: Kind::Do, source: Source::Texts, place: Some("bank".into()), is_direct, brings: false };
        for is_direct in [false, true] {
            assert_eq!(verdict_there(Mode::Free, &nature(is_direct), Source::Texts, Source::Texts), Verdict::Ask);
            assert_eq!(verdict_there(Mode::Free, &nature(is_direct), Source::Texts, Source::Own), Verdict::Do, "it was only read there");
        }
    }

    #[test]
    fn each_mode_asks_what_it_says() {
        let of = |mode| [Kind::See, Kind::Do, Kind::File, Kind::Sensitive].map(|kind| verdict(mode, kind, Source::Names));
        assert_eq!(of(Mode::Auto), [Verdict::Do, Verdict::Do, Verdict::Ask, Verdict::Ask]);
        assert_eq!(of(Mode::Files), [Verdict::Do, Verdict::Do, Verdict::Do, Verdict::Ask]);
        for mode in [Mode::Manual, Mode::Plan] { assert_eq!(of(mode), [Verdict::Do, Verdict::Ask, Verdict::Ask, Verdict::Ask]) }
        for mode in [Mode::Auto, Mode::Files] {
            for kind in [Kind::Do, Kind::File] { assert_eq!(verdict(mode, kind, Source::Texts), Verdict::Ask, "{mode:?}") }
        }
    }

    #[test]
    fn turning_the_computer_off_always_leaves_time_to_say_no() {
        for mode in [Mode::Auto, Mode::Manual, Mode::Files, Mode::Plan] { assert_eq!(verdict(mode, Kind::Power, Source::Own), Verdict::Ask, "{mode:?}") }
        assert_eq!(verdict(Mode::Free, Kind::Power, Source::Names), Verdict::Countdown);
        assert_eq!(verdict(Mode::Free, Kind::Power, Source::Texts), Verdict::Ask);
    }

    #[test]
    fn what_was_read_is_not_remembered_nor_carried_away() {
        for heard in [Source::Names, Source::Texts] {
            assert_eq!(verdict_for(Mode::Free, "memory.keep", Kind::Do, heard), Verdict::Never);
            assert_eq!(verdict_for(Mode::Free, "site.open", Kind::Do, heard), Verdict::Ask);
        }
        for name in ["memory.keep", "site.open"] { assert_eq!(verdict_for(Mode::Auto, name, Kind::Do, Source::Own), Verdict::Do) }
    }

    #[test]
    fn what_does_no_harm_is_done_after_a_reading_and_the_rest_asks() {
        for name in HARMLESS {
            let action = super::super::catalog::ACTIONS.iter().find(|action| action.name == *name).unwrap_or_else(|| panic!("{name}"));
            assert_eq!(action.kind, Kind::Do, "{name}");
            assert_eq!(verdict_for(Mode::Auto, name, Kind::Do, Source::Texts), Verdict::Do, "{name}");
            for mode in [Mode::Manual, Mode::Plan] { assert_eq!(verdict_for(mode, name, Kind::Do, Source::Texts), Verdict::Ask, "{name}") }
        }
        for name in ["note.create", "reminder.create", "microphone.switch", "quiet.set", "setting.switch", "file.open", "program.open", "program.close", "site.open", "screen.lock"] { assert_eq!(verdict_for(Mode::Auto, name, Kind::Do, Source::Texts), Verdict::Ask, "{name}") }
    }

    #[test]
    fn a_page_is_known_by_its_name() {
        let opens = |path: &str| opens_a_page("file.open", &serde_json::json!({ "path": path }));
        for path in ["Desktop/a.html", "Desktop/a.HTM ", "D:/a.b.svg"] { assert!(opens(path), "{path}") }
        for path in ["Desktop/a.txt", "Desktop/html", "Desktop/a.html/b.pdf"] { assert!(!opens(path), "{path}") }
        assert!(!opens_a_page("file.create", &serde_json::json!({ "path": "Desktop/a.html" })));
    }

    /// What the user reads in the settings is what this door does. The columns are in the order of `RICK_MODES`,
    /// and then without limits. Writing a script is of the kind `File`, and `Places` refuses it in the other modes.
    #[test]
    fn the_table_of_the_settings_is_true() {
        let page = include_str!("../../../src/rick/settings/mode-table.js");
        let kinds = [("see", Kind::See), ("act", Kind::Do), ("file", Kind::File), ("read", Kind::Sensitive), ("sensitive", Kind::Sensitive), ("power", Kind::Power), ("delete", Kind::Delete), ("run", Kind::Run), ("press", Kind::Press)];
        for (name, kind) in kinds {
            let told = page.lines().find_map(|line| line.trim().strip_prefix(&format!("{name}: '"))?.split('\'').next()).unwrap_or_else(|| panic!("no line for {name}"));
            let done = [Mode::Manual, Mode::Plan, Mode::Auto, Mode::Files, Mode::Free].map(|mode| match verdict(mode, kind, Source::Own) { Verdict::Do => "does", Verdict::Ask => "asks", Verdict::Confirm | Verdict::Click | Verdict::Press => "confirms", Verdict::Countdown => "waits", Verdict::Never => "never" });
            assert_eq!(told, done.join(" "), "{name}");
        }
    }

    #[test]
    fn the_page_cannot_ask_for_the_mode_without_questions() {
        assert!(serde_json::from_str::<Mode>("\"free\"").is_err());
        assert_eq!(serde_json::from_str::<Mode>("\"files\"").unwrap(), Mode::Files);
    }
}
