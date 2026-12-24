//! Where each thing said begins and ends. A pause in the middle of a sentence does not end it.

use super::engine::{PIECE, RATE};
use std::collections::VecDeque;

const STARTS_AT: f32 = 0.5;
/// Lower than the start: the end of a word is weaker than its beginning.
const GOES_ON_AT: f32 = 0.35;
pub const fn pieces(milliseconds: usize) -> usize { milliseconds * RATE as usize / 1000 / PIECE }
/// What came just before, or the first letter would be cut.
const KEPT_BEFORE: usize = pieces(400);
const SURE_AFTER: usize = pieces(100);
/// Rick stops speaking for what is heard over him, so it has to be more than a cough.
const SURE_OVER_HIM_AFTER: usize = pieces(250);
/// Enough to be read while the pause goes on, so nothing is left to do when it ends.
const PAUSE_TO_READ: usize = pieces(350);
/// Until something is known about what was said.
const PAUSE_THAT_ENDS: usize = pieces(1000);
/// The tone is told best with this much silence after it, and worse with more.
const QUIET_AFTER_TONE: usize = pieces(200);
/// A door or a cough is shorter than any word that matters.
const SHORTEST: usize = pieces(200);
const LONGEST: usize = pieces(30_000);

#[derive(Debug, PartialEq)]
pub enum Heard { Nothing, Started, Paused, Said(Vec<f32>), WasNoise }

#[derive(Default)]
pub struct Utterance { before: VecDeque<Vec<f32>>, sound: Vec<f32>, spoken: usize, quiet: usize, is_going: bool, is_over_him: bool, ends_after: Option<usize> }

impl Utterance {
    /// Whether Rick is speaking now, too.
    pub fn over_him(&mut self, is_over_him: bool) { self.is_over_him = is_over_him }
    pub fn is_going(&self) -> bool { self.is_going }
    pub fn is_speaking(&self) -> bool { self.is_going && self.quiet == 0 }
    pub fn so_far(&self) -> &[f32] { &self.sound }
    /// What was said, for its tone to be judged.
    pub fn tone(&self) -> &[f32] { &self.sound[..self.sound.len() - self.quiet.saturating_sub(QUIET_AFTER_TONE) * PIECE] }
    /// How long this pause has to be, in ms. The next one starts over.
    pub fn ends_after(&mut self, milliseconds: usize) { self.ends_after = Some(pieces(milliseconds)) }

    pub fn take(&mut self, piece: &[f32], chance: f32) -> Heard {
        if self.is_going { self.go_on(piece, chance) } else { self.wait(piece, chance) }
    }

    fn wait(&mut self, piece: &[f32], chance: f32) -> Heard {
        self.before.push_back(piece.into());
        self.spoken = if chance >= STARTS_AT { self.spoken + 1 } else { 0 };
        let sure_after = if self.is_over_him { SURE_OVER_HIM_AFTER } else { SURE_AFTER };
        if self.spoken < sure_after {
            if self.before.len() > KEPT_BEFORE + sure_after { self.before.pop_front(); }
            return Heard::Nothing;
        }
        self.sound = self.before.drain(..).flatten().collect();
        (self.is_going, self.quiet) = (true, 0);
        Heard::Started
    }

    fn go_on(&mut self, piece: &[f32], chance: f32) -> Heard {
        self.sound.extend_from_slice(piece);
        if chance >= GOES_ON_AT { self.spoken += 1; self.quiet = 0; self.ends_after = None } else { self.quiet += 1 }
        if self.quiet < self.ends_after.unwrap_or(PAUSE_THAT_ENDS) && self.sound.len() < LONGEST * PIECE {
            return if self.quiet == PAUSE_TO_READ && self.spoken >= SHORTEST { Heard::Paused } else { Heard::Nothing };
        }
        let Utterance { sound, spoken, .. } = std::mem::take(self);
        if spoken >= SHORTEST { Heard::Said(sound) } else { Heard::WasNoise }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Each letter is 128 ms: "s" is speech, "." is silence.
    fn hear(script: &str) -> Vec<String> {
        let mut utterance = Utterance::default();
        script.chars().flat_map(|letter| std::iter::repeat_n(letter, 4)).filter_map(|letter| match utterance.take(&[0.1; PIECE], if letter == 's' { 0.9 } else { 0.05 }) {
            Heard::Nothing | Heard::Paused => None,
            Heard::Started => Some("started".into()),
            Heard::Said(sound) => Some(format!("said {}", sound.len() / PIECE / 4)),
            Heard::WasNoise => Some("noise".into()),
        }).collect()
    }

    #[test]
    fn a_pause_to_think_does_not_cut_the_sentence() {
        assert_eq!(hear("....ssss....ssss........"), ["started", "said 23"]);
        assert_eq!(hear("ssss..........ssss.........."), ["started", "said 11", "started", "said 14"]);
    }

    #[test]
    fn each_pause_is_offered_to_be_read_once_before_it_ends() {
        let mut utterance = Utterance::default();
        let mut hear = |count: usize, chance: f32| (0..count).map(|_| utterance.take(&[0.1; PIECE], chance)).filter(|heard| *heard == Heard::Paused).count();
        assert_eq!(hear(20, 0.9), 0);
        assert_eq!(hear(PAUSE_TO_READ, 0.0), 1);
        assert_eq!(hear(10, 0.9), 0);
        assert_eq!(hear(PAUSE_THAT_ENDS - 1, 0.0), 1, "the voice came back, so it is read again");
    }

    #[test]
    fn a_pause_lasts_what_it_was_told_to_and_only_that_one() {
        let mut utterance = Utterance::default();
        let quiet_until_said = |utterance: &mut Utterance| (1..200).find(|_| matches!(utterance.take(&[0.1; PIECE], 0.0), Heard::Said(_)));
        let speak = |utterance: &mut Utterance| (0..20).for_each(|_| { utterance.take(&[0.1; PIECE], 0.9); });
        speak(&mut utterance);
        utterance.ends_after(2500);
        assert_eq!(quiet_until_said(&mut utterance), Some(pieces(2500)));
        speak(&mut utterance);
        utterance.ends_after(2500);
        speak(&mut utterance);
        assert_eq!(quiet_until_said(&mut utterance), Some(PAUSE_THAT_ENDS));
    }

    #[test]
    fn it_takes_more_than_a_cough_to_stop_him() {
        let starts_after = |is_over_him: bool| { let mut utterance = Utterance::default(); utterance.over_him(is_over_him); (1..50).find(|_| utterance.take(&[0.1; PIECE], 0.9) == Heard::Started) };
        assert_eq!((starts_after(false), starts_after(true)), (Some(SURE_AFTER), Some(SURE_OVER_HIM_AFTER)));
    }

    #[test]
    fn the_tone_keeps_only_a_little_of_the_silence() {
        let mut utterance = Utterance::default();
        (0..20).for_each(|_| { utterance.take(&[0.1; PIECE], 0.9); });
        assert_eq!(utterance.tone().len(), 20 * PIECE);
        (0..PAUSE_TO_READ).for_each(|_| { utterance.take(&[0.1; PIECE], 0.0); });
        assert_eq!(utterance.tone().len(), (20 + QUIET_AFTER_TONE) * PIECE);
    }

    #[test]
    fn a_short_noise_is_not_speech() {
        assert_eq!(hear("....s..........").last().map(String::as_str), Some("noise"));
        assert!(hear("..............").is_empty());
    }

    #[test]
    fn someone_who_never_stops_is_cut_after_half_a_minute() {
        assert_eq!(hear(&"s".repeat(240))[..2], ["started", "said 234"]);
    }
}
