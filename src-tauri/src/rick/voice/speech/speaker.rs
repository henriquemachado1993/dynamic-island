//! Rick out loud: the chosen voice, at the chosen speed, or the reserve when that one cannot. What he says does not
//! leave the computer.

use super::player::Player;
use super::stretch::Stretch;
use super::{Chosen, Maker, Mouth, RESERVE};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Longer than any answer he gives, with someone speaking over it.
const LONGEST: Duration = Duration::from_secs(120);
const LOOKS_EVERY: Duration = Duration::from_millis(15);
const SPEEDS: std::ops::RangeInclusive<f32> = 0.7..=1.5;

struct Kept { chosen: Chosen, language: String, mouth: Box<dyn Mouth> }

/// `kept`: one voice for each language spoken in the conversation, so that going from one to the other does not wait.
#[derive(Default)]
pub struct Speaker { kept: Mutex<Vec<Kept>>, is_cut: AtomicBool, is_paused: AtomicBool }

/// What one voice needs to be opened.
pub struct Wanted<'a> { pub maker: &'a Maker, pub folder: &'a Path, pub chosen: &'a Chosen, pub language: &'a str }

impl Speaker {
    /// Opens the voice before it is needed, because some take a second.
    pub fn get_ready(&self, wanted: &Wanted) -> Result<(), String> { self.ready(&mut self.kept.lock().unwrap(), wanted).map(|_| ()) }

    /// Returns where it is among those kept.
    fn ready(&self, kept: &mut Vec<Kept>, wanted: &Wanted) -> Result<usize, String> {
        if let Some(at) = kept.iter().position(|kept| kept.chosen == *wanted.chosen && kept.language == wanted.language) { return Ok(at) }
        // The one it takes the place of leaves first, or both would be in memory. So does the same model in another language.
        let is_same_model = |kept: &Kept| wanted.maker.packs.is_empty() && kept.chosen.maker == wanted.chosen.maker;
        kept.retain(|kept| kept.language != wanted.language && !is_same_model(kept));
        let mouth = (wanted.maker.open)(wanted.folder, &wanted.chosen.voice, wanted.language)?;
        kept.push(Kept { chosen: wanted.chosen.clone(), language: wanted.language.into(), mouth });
        Ok(kept.len() - 1)
    }

    /// Returns when he finished, or was cut, with how long he took to begin.
    pub fn say(&self, wanted: &Wanted, text: &str, speed: f32) -> Result<Option<Duration>, String> {
        let asked = Instant::now();
        let mut kept = self.kept.lock().unwrap();
        self.is_cut.store(false, Ordering::Relaxed);
        self.is_paused.store(false, Ordering::Relaxed);
        let at = self.ready(&mut kept, wanted)?;
        let opening = asked.elapsed();
        let spoken = speak(kept[at].mouth.as_mut(), text, speed, self);
        // Broken once, it is opened again the next time.
        if spoken.is_err() { kept.remove(at); }
        spoken.map(|began| began.map(|began| opening + began))
    }

    /// As `say`, but always with some voice, if Windows has one. Returns why the chosen one could not, too.
    pub fn say_anyway(&self, wanted: &Wanted, text: &str, speed: f32) -> (Option<Duration>, Option<String>) {
        match self.say(wanted, text, speed) {
            Ok(began) => (began, None),
            Err(why) if wanted.maker.id == RESERVE.id => (None, Some(why)),
            Err(why) => {
                let reserve = (RESERVE.open)(wanted.folder, "", wanted.language).and_then(|mut mouth| speak(mouth.as_mut(), text, speed, self));
                (reserve.ok().flatten(), Some(why))
            }
        }
    }

    /// Paused, he goes on later from the same word.
    pub fn pause(&self, is_paused: bool) { self.is_paused.store(is_paused, Ordering::Relaxed) }
    pub fn be_quiet(&self) { self.is_cut.store(true, Ordering::Relaxed) }
    /// The conversation ended, and the memory of the voice is given back.
    pub fn close(&self) { self.be_quiet(); self.kept.lock().unwrap().clear() }
}

/// The voice makes the sound in a thread, so that it is heard while the rest is made, and may be cut at any moment.
fn speak(mouth: &mut dyn Mouth, text: &str, speed: f32, speaker: &Speaker) -> Result<Option<Duration>, String> {
    let rate = mouth.rate();
    let mut stretch = Stretch::new(rate, speed.clamp(*SPEEDS.start(), *SPEEDS.end()));
    let mut player = Player::open(rate).map_err(|error| error.message())?;
    let since = Instant::now();
    let goes_on = || !speaker.is_cut.load(Ordering::Relaxed) && since.elapsed() < LONGEST;
    std::thread::scope(|scope| {
        let (give, take) = channel::<Vec<f32>>();
        let making = scope.spawn(move || mouth.speak(text, &mut |sound| give.send(sound.to_vec()).is_ok()));
        let heed_pause = |player: &mut Player| player.hold(speaker.is_paused.load(Ordering::Relaxed)).map_err(|error| error.message());
        while goes_on() {
            heed_pause(&mut player)?;
            match take.recv_timeout(LOOKS_EVERY) {
                Ok(sound) => player.add(&stretch.take(&sound)).map_err(|error| error.message())?,
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
        // Being quiet is at once: only what is left to make is waited for, without a sound.
        if !goes_on() { let began = player.began(); drop(player); drop(take); let _ = making.join(); return Ok(began) }
        let made = making.join().map_err(|_| "it stopped in the middle")?;
        player.add(&stretch.end()).and_then(|()| player.end()).map_err(|error| error.message())?;
        while goes_on() && !player.is_silent() { heed_pause(&mut player)?; std::thread::sleep(LOOKS_EVERY) }
        // What was already heard is not said again by the reserve.
        if player.began().is_some() { Ok(player.began()) } else { made.map(|()| None) }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    struct FakeMouth { breaks: bool }
    impl Mouth for FakeMouth {
        fn rate(&self) -> u32 { 8000 }
        fn speak(&mut self, _: &str, _: &mut dyn FnMut(&[f32]) -> bool) -> Result<(), String> { if self.breaks { Err("broken".into()) } else { Ok(()) } }
    }
    fn wanted<'a>(maker: &'a Maker, chosen: &'a Chosen) -> Wanted<'a> { Wanted { maker, folder: Path::new(""), chosen, language: "xx-XX" } }
    fn maker(open: fn(&Path, &str, &str) -> Result<Box<dyn Mouth>, String>) -> Maker { Maker { id: "fake", parts: &[], packs: &[], voices: |_| vec![], open } }

    #[test]
    fn a_voice_is_opened_once_for_the_whole_conversation() {
        static OPENED: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let maker = maker(|_, _, _| { OPENED.fetch_add(1, Ordering::Relaxed); Ok(Box::new(FakeMouth { breaks: false })) });
        let (speaker, one, other) = (Speaker::default(), Chosen { maker: "fake".into(), voice: "a".into() }, Chosen { maker: "fake".into(), voice: "b".into() });
        for chosen in [&one, &one, &other] { speaker.get_ready(&wanted(&maker, chosen)).unwrap() }
        assert_eq!(OPENED.load(Ordering::Relaxed), 2);
        speaker.close();
        assert!(speaker.kept.lock().unwrap().is_empty());
    }

    #[test]
    fn two_languages_stay_open_only_when_each_one_is_another_model() {
        const PACKS: &[super::super::Pack] = &[super::super::Pack { language: "pt", parts: &[] }, super::super::Pack { language: "en", parts: &[] }];
        let one_model = maker(|_, _, _| Ok(Box::new(FakeMouth { breaks: false })));
        let (chosen, open) = (Chosen { maker: "fake".into(), voice: "a".into() }, one_model.open);
        let of_each = Maker { packs: PACKS, open, ..maker(open) };
        for (maker, stay) in [(&one_model, 1), (&of_each, 2)] {
            let speaker = Speaker::default();
            for language in ["pt-BR", "en-US", "pt-BR"] { speaker.get_ready(&Wanted { language, ..wanted(maker, &chosen) }).unwrap() }
            assert_eq!(speaker.kept.lock().unwrap().len(), stay);
        }
    }

    #[test]
    fn why_the_chosen_voice_could_not_is_told() {
        let (speaker, chosen) = (Speaker::default(), Chosen::default());
        let closed = maker(|_, _, _| Err("not here".into()));
        assert_eq!(speaker.say_anyway(&wanted(&closed, &chosen), "a", 1.0), (None, Some("not here".into())));
    }

    /// Heard by whoever runs it, in every voice that is here: `SPEECH=<folder> cargo test says_hello -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn says_hello_until_the_end() {
        let root = std::path::PathBuf::from(std::env::var_os("SPEECH").unwrap());
        for (maker, language, text) in super::super::MAKERS.iter().filter(|maker| maker.id != "supertonic").flat_map(|maker| [(maker, "pt-BR", "Oi, eu sou o Rick. Tudo bem?"), (maker, "en-US", "Hi, I am Rick. How are you?")]) {
            let (speaker, chosen, folder) = (Speaker::default(), Chosen { maker: maker.id.into(), voice: String::new() }, root.join(maker.id));
            let since = Instant::now();
            let began = speaker.say(&Wanted { maker, folder: &folder, chosen: &chosen, language }, text, 1.0).unwrap();
            println!("{} {language}: began in {began:?}, ended in {:?}", maker.id, since.elapsed());
            assert!(began.is_some() && since.elapsed() > Duration::from_millis(900));
        }
    }
}
