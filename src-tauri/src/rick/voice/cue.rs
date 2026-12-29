//! The sounds of Rick, for when the island cannot be seen. The user chooses the set; scripts/rick-sounds makes them.

use std::time::Duration;
use windows::core::PCWSTR;
use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_MEMORY, SND_NODEFAULT};

type Sound = &'static [u8];
/// One for each moment, in the order of `MOMENTS`.
struct Set { name: &'static str, sounds: [Sound; 5], is_like_speech: bool }
const MOMENTS: [&str; 5] = ["on", "off", "ask", "done", "unclear"];
macro_rules! sound { ($set:literal, $moment:literal) => { include_bytes!(concat!("cues/", $set, "-", $moment, ".wav")) as Sound } }
macro_rules! set { ($set:literal, $is_like_speech:literal) => { Set { name: $set, sounds: [sound!($set, "on"), sound!($set, "off"), sound!($set, "ask"), sound!($set, "done"), sound!($set, "unclear")], is_like_speech: $is_like_speech } } }
/// The microphone took those that are like speech for words, such as "Huh?" (`the_real_ears_take_no_sound_for_words`).
static SETS: [Set; 6] = [set!("alive", true), set!("drop", false), set!("wood", false), set!("glass", false), set!("silk", true), set!("star", true)];

/// What comes before the samples in these files.
const HEAD: usize = 44;
const SAMPLES_A_MS: f32 = 44.1;
/// Below this part of its loudest, what is left of a sound is not taken for a voice.
const FADED: f32 = 0.1;
/// From the order to play until it comes back through the microphone.
const ON_THE_WAY: Duration = Duration::from_millis(200);

pub struct Cue { sound: Sound, is_like_speech: bool }
impl Cue {
    pub fn of(set: &str, moment: &str) -> Option<Self> {
        let at = MOMENTS.iter().position(|known| *known == moment)?;
        SETS.iter().find(|known| known.name == set).map(|set| Cue { sound: set.sounds[at], is_like_speech: set.is_like_speech })
    }
    fn samples(&self) -> Vec<f32> { self.sound[HEAD..].chunks_exact(2).map(|bytes| f32::from(i16::from_le_bytes([bytes[0], bytes[1]])) / 32768.0).collect() }
    /// How long he does not listen, so as not to answer himself. None for what is never taken for a voice.
    pub fn deaf_for(&self) -> Option<Duration> {
        if !self.is_like_speech { return None }
        let samples = self.samples();
        let loudest = samples.iter().fold(0.0f32, |top, sample| top.max(sample.abs()));
        let heard = samples.iter().rposition(|sample| sample.abs() > loudest * FADED).unwrap_or(0);
        Some(Duration::from_millis((heard as f32 / SAMPLES_A_MS) as u64) + ON_THE_WAY)
    }
    /// It lives in the program itself, so it is there for as long as it plays.
    pub fn play(&self) { let _ = unsafe { PlaySoundW(PCWSTR(self.sound.as_ptr().cast()), None, SND_MEMORY | SND_ASYNC | SND_NODEFAULT) }; }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rick::voice::{engine::{Engine, PIECE, RATE}, utterance::{Heard, Utterance}};

    fn every_cue() -> impl Iterator<Item = (String, Cue)> { SETS.iter().flat_map(|set| MOMENTS.map(|moment| (format!("{} {moment}", set.name), Cue::of(set.name, moment).unwrap()))) }

    #[test]
    fn every_sound_is_a_short_recording_that_is_neither_silent_nor_too_loud() {
        for (name, cue) in every_cue() {
            assert_eq!((&cue.sound[..4], &cue.sound[36..40]), (&b"RIFF"[..], &b"data"[..]), "{name}");
            let samples = cue.samples();
            let loudest = samples.iter().fold(0.0f32, |top, sample| top.max(sample.abs()));
            assert!((0.1..=0.71).contains(&loudest) && samples.len() as f32 / SAMPLES_A_MS < 1700.0, "{name}");
        }
        assert!(Cue::of("none", "on").is_none() && Cue::of("alive", "other").is_none());
    }

    #[test]
    fn he_stops_listening_only_for_the_sounds_that_are_like_speech() {
        for (name, cue) in every_cue() {
            assert_eq!(cue.deaf_for().is_some(), ["alive", "silk", "star"].iter().any(|set| name.starts_with(set)), "{name}");
            assert!(cue.deaf_for().is_none_or(|time| (300..1500).contains(&time.as_millis())), "{name}");
        }
    }

    /// Makes a short sound: `cargo test windows_plays -- --ignored`.
    #[test]
    #[ignore]
    fn windows_plays_it_from_memory() {
        let (cue, began) = (Cue::of("alive", "on").unwrap(), std::time::Instant::now());
        let was_played = unsafe { PlaySoundW(PCWSTR(cue.sound.as_ptr().cast()), None, SND_MEMORY | SND_NODEFAULT) }.as_bool();
        assert!(was_played && began.elapsed() > Duration::from_millis(250), "{was_played} {:?}", began.elapsed());
    }

    /// `VOICE_MODELS` is the folder of what was downloaded: `cargo test the_real_ears -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn the_real_ears_take_no_sound_for_words() {
        let mut engine = Engine::open(std::path::Path::new(&std::env::var_os("VOICE_MODELS").unwrap())).unwrap();
        let mut taken = Vec::new();
        for (name, cue) in every_cue() {
            let samples = cue.samples();
            let heard: Vec<f32> = (0..samples.len() * RATE as usize / 44_100).map(|at| { let from = at * 441 / 160; samples[from..(from + 3).min(samples.len())].iter().sum::<f32>() / 3.0 }).collect();
            // The microphone closes with this one.
            if name.ends_with("off") { continue }
            println!("{name}: deaf for {:?}", cue.deaf_for());
            for (loud, late) in [1.0, 0.3, 0.1].into_iter().flat_map(|loud| [40, 120, 180].map(|late| (loud, late))) {
                engine.forget_what_was_heard();
                let mut all = vec![0.0; late * RATE as usize / 1000];
                all.extend(heard.iter().map(|sample| sample * loud));
                all.extend(vec![0.0; RATE as usize * 2]);
                let deaf = cue.deaf_for().map_or(0, |time| time.as_millis() as usize * RATE as usize / 1000);
                let mut utterance = Utterance::default();
                for piece in all[deaf..].chunks_exact(PIECE) {
                    let chance = engine.chance_of_speech(piece);
                    if let Heard::Said(sound) = utterance.take(piece, chance) { taken.push(format!("{name} x{loud} +{late} ms: {:?}", engine.write_down(&sound))) }
                }
            }
        }
        assert!(taken.is_empty(), "{taken:#?}");
    }
}
