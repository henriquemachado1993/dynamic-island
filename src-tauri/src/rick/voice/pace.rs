//! How long a pause has to be for the sentence to be over. Someone who sounds and reads as having ended is answered
//! soon, and someone who stopped at "remind me to" is given time to think.

/// Chosen by the user.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Pace { Quick, Normal, Calm }

/// In ms: when it ended, when only the tone goes on (it is less sure with short orders, and who goes on late still joins
/// the request), when the words ask for more, and when the tone cannot be told.
struct Waits { ended: usize, doubt: usize, thinking: usize, toneless: usize }

/// No order ends in one of these, so more is coming. In both languages, because Rick hears both.
const LEAVE_HANGING: &[&str] = &[
    "a", "o", "as", "os", "um", "uma", "uns", "umas", "e", "ou", "mas", "que", "se", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas", "ao", "à", "às", "aos",
    "com", "sem", "por", "para", "pra", "pro", "pelo", "pela", "até", "porque", "quando", "como", "chamado", "chamada", "meu", "minha", "é", "hum", "ahn",
    "the", "an", "and", "or", "but", "to", "of", "in", "at", "for", "from", "with", "that", "my", "because", "called", "named", "um", "uh",
];

impl Pace {
    pub fn named(name: &str) -> Self {
        match name { "quick" => Pace::Quick, "calm" => Pace::Calm, _ => Pace::Normal }
    }
    fn waits(self) -> Waits {
        match self {
            Pace::Quick => Waits { ended: 400, doubt: 800, thinking: 1800, toneless: 700 },
            Pace::Normal => Waits { ended: 600, doubt: 1200, thinking: 2500, toneless: 1000 },
            Pace::Calm => Waits { ended: 1000, doubt: 2200, thinking: 3500, toneless: 1800 },
        }
    }
    /// The pause that ends a sentence, in ms. `has_ended` is what the tone says, when something here can tell.
    pub fn pause_after(self, text: &str, has_ended: Option<bool>) -> usize {
        let waits = self.waits();
        if is_hanging(text) { return waits.thinking }
        match has_ended { Some(true) => waits.ended, Some(false) => waits.doubt, None => waits.toneless }
    }
}

fn is_hanging(text: &str) -> bool {
    // A question may end in any word: "what is it for?"
    if text.trim_end().ends_with('?') { return false }
    let last = text.split(|letter: char| !letter.is_alphanumeric()).rfind(|word| !word.is_empty()).unwrap_or_default().to_lowercase();
    LEAVE_HANGING.contains(&last.as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn who_stopped_in_the_middle_has_time_to_think() {
        for text in ["Cria um lembrete para amanhã às.", "Cria uma pasta chamada", "Abre o Spotify e...", "Remind me to"] {
            assert_eq!(Pace::Normal.pause_after(text, Some(true)), 2500, "{text}");
        }
    }

    #[test]
    fn who_ended_is_answered_sooner_than_before() {
        assert_eq!(Pace::Normal.pause_after("Abre o Spotify.", Some(true)), 600);
        assert_eq!(Pace::Normal.pause_after("Me lembra às 9.", Some(true)), 600);
        assert_eq!(Pace::Normal.pause_after("What is it for?", Some(true)), 600);
        assert_eq!(Pace::Normal.pause_after("", Some(false)), 1200);
    }

    #[test]
    fn without_the_tone_it_is_as_it_always_was() {
        assert_eq!(Pace::Normal.pause_after("Abre o Spotify.", None), 1000);
    }

    #[test]
    fn each_pace_waits_longer_than_the_one_before() {
        for (text, ended) in [("Abre", Some(true)), ("Abre", Some(false)), ("Abre o", None), ("Abre", None)] {
            let [quick, normal, calm] = ["quick", "normal", "calm"].map(|name| Pace::named(name).pause_after(text, ended));
            assert!(quick < normal && normal < calm);
        }
        assert_eq!(Pace::named("other"), Pace::Normal);
    }
}
