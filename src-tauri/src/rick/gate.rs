//! The only door to doing something: how much the user wants to be asked, and what each kind of action needs in each mode.

use super::catalog::Kind;

#[derive(Clone, Copy, PartialEq, Debug, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Does what is easy to undo and asks for the rest.
    Auto,
    Manual,
    /// Shows every step first, and one yes starts them.
    Plan,
    /// Asks nothing. Never comes from the page: it is turned on apart and lasts some minutes (`Free`).
    #[serde(skip)]
    Free,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Verdict {
    Do,
    Ask,
    /// A click on a button that says what will be deleted. A yes to other things never counts for it.
    Confirm,
    Never,
}

/// `has_read_outside`: something written by others is in this conversation, and may be giving the orders.
pub fn verdict(mode: Mode, kind: Kind, has_read_outside: bool) -> Verdict {
    match (kind, mode) {
        (Kind::See, _) => Verdict::Do,
        (Kind::Delete, Mode::Free) if !has_read_outside => Verdict::Do,
        (Kind::Delete, _) => Verdict::Confirm,
        (_, Mode::Free) => Verdict::Do,
        _ if has_read_outside => Verdict::Ask,
        (Kind::Do, Mode::Auto) => Verdict::Do,
        _ => Verdict::Ask,
    }
}

/// What is remembered for good would keep a hidden order for good too, so nothing read outside gets there in any mode.
pub fn verdict_for(mode: Mode, name: &str, kind: Kind, has_read_outside: bool) -> Verdict {
    if name == "memory.keep" && has_read_outside { Verdict::Never } else { verdict(mode, kind, has_read_outside) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deleting_is_confirmed_in_every_mode_that_asks() {
        for mode in [Mode::Auto, Mode::Manual, Mode::Plan] {
            for outside in [false, true] {
                assert_eq!(verdict(mode, Kind::Delete, outside), Verdict::Confirm, "{mode:?}");
            }
        }
    }

    #[test]
    fn without_questions_only_deleting_after_reading_outside_is_confirmed() {
        for kind in [Kind::See, Kind::Do, Kind::Sensitive, Kind::Delete] {
            assert_eq!(verdict(Mode::Free, kind, false), Verdict::Do, "{kind:?}");
        }
        assert_eq!(verdict(Mode::Free, Kind::Delete, true), Verdict::Confirm);
        assert_eq!(verdict(Mode::Free, Kind::Sensitive, true), Verdict::Do);
    }

    #[test]
    fn each_mode_asks_what_it_says() {
        let of = |mode| [Kind::See, Kind::Do, Kind::Sensitive].map(|kind| verdict(mode, kind, false));
        assert_eq!(of(Mode::Auto), [Verdict::Do, Verdict::Do, Verdict::Ask]);
        assert_eq!(of(Mode::Manual), [Verdict::Do, Verdict::Ask, Verdict::Ask]);
        assert_eq!(of(Mode::Plan), [Verdict::Do, Verdict::Ask, Verdict::Ask]);
        assert_eq!(verdict(Mode::Auto, Kind::Do, true), Verdict::Ask);
    }

    #[test]
    fn nothing_read_outside_is_remembered() {
        assert_eq!(verdict_for(Mode::Free, "memory.keep", Kind::Do, true), Verdict::Never);
        assert_eq!(verdict_for(Mode::Auto, "memory.keep", Kind::Do, false), Verdict::Do);
    }

    #[test]
    fn the_page_cannot_ask_for_the_mode_without_questions() {
        assert!(serde_json::from_str::<Mode>("\"free\"").is_err());
        assert_eq!(serde_json::from_str::<Mode>("\"plan\"").unwrap(), Mode::Plan);
    }
}
