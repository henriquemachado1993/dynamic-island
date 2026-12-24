//! Rick out loud, with the voices of Windows. What he says does not leave the computer.

use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use windows::core::{Result, HSTRING};
use windows::Foundation::TypedEventHandler;
use windows::Media::Core::MediaSource;
use windows::Media::Playback::{MediaPlaybackSession, MediaPlaybackState, MediaPlayer};
use windows::Media::SpeechSynthesis::{SpeechAppendedSilence, SpeechSynthesizer, VoiceInformation};
use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_FILENAME, SND_NODEFAULT};

/// The sounds Windows has for talking to it, for when the island cannot be seen.
pub fn cue(what: &str) {
    let file = match what { "on" => "Speech On", "off" => "Speech Off", "ask" => "Speech Disambiguation", "done" => "Speech Sleep", "unclear" => "Speech Misrecognition", _ => return };
    let folder = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".into());
    let _ = unsafe { PlaySoundW(&HSTRING::from(format!(r"{folder}\Media\{file}.wav")), None, SND_FILENAME | SND_ASYNC | SND_NODEFAULT) };
}

/// Longer than any answer he gives.
const LONGEST: Duration = Duration::from_secs(60);

/// Whoever is speaking now can be cut by sending to it.
#[derive(Default)]
pub struct Speaker { cut: Mutex<Option<Sender<()>>> }

/// "pt" of "pt-BR".
fn main_part(language: &str) -> &str {
    language.split('-').next().unwrap_or_default()
}
/// The voice of that country, or at least of that language.
fn voice_for(language: &str) -> Option<VoiceInformation> {
    let voices: Vec<_> = SpeechSynthesizer::AllVoices().ok()?.into_iter().filter_map(|voice| { let speaks = voice.Language().ok()?.to_string(); Some((speaks, voice)) }).collect();
    let find = |fits: &dyn Fn(&str) -> bool| voices.iter().find(|(speaks, _)| fits(speaks)).map(|(_, voice)| voice.clone());
    find(&|speaks| speaks.eq_ignore_ascii_case(language)).or_else(|| find(&|speaks| main_part(speaks).eq_ignore_ascii_case(main_part(language))))
}
pub fn has_voice(language: &str) -> bool {
    voice_for(language).is_some()
}

impl Speaker {
    /// Returns when he finished, or was cut, with how long he took to begin.
    pub fn say(&self, text: &str, language: &str) -> Result<Option<Duration>> {
        let asked = Instant::now();
        let Some(voice) = voice_for(language) else { return Ok(None) };
        let synthesizer = SpeechSynthesizer::new()?;
        synthesizer.SetVoice(&voice)?;
        // Otherwise almost a second of nothing follows the last word, and he does not hear during it.
        synthesizer.Options()?.SetAppendedSilence(SpeechAppendedSilence::Min)?;
        let sound = synthesizer.SynthesizeTextToStreamAsync(&HSTRING::from(text))?.get()?;
        let player = MediaPlayer::new()?;
        // Otherwise Windows, and the island with it, would take him for a song.
        player.CommandManager()?.SetIsEnabled(false)?;
        let (tell, ended) = channel();
        let told = tell.clone();
        player.MediaEnded(&TypedEventHandler::new(move |_, _| { let _ = told.send(()); Ok(()) }))?;
        let (tell_began, began) = channel();
        player.PlaybackSession()?.PlaybackStateChanged(&TypedEventHandler::new(move |session: windows::core::Ref<MediaPlaybackSession>, _| {
            if session.ok()?.PlaybackState()? == MediaPlaybackState::Playing { let _ = tell_began.send(asked.elapsed()); }
            Ok(())
        }))?;
        *self.cut.lock().unwrap() = Some(tell);
        player.SetSource(&MediaSource::CreateFromStream(&sound, &sound.ContentType()?)?)?;
        player.Play()?;
        let waited = ended.recv_timeout(LONGEST);
        if matches!(waited, Err(RecvTimeoutError::Timeout)) { player.Pause()? }
        player.Close()?;
        Ok(began.try_recv().ok())
    }
    pub fn be_quiet(&self) {
        if let Some(cut) = self.cut.lock().unwrap().take() { let _ = cut.send(()); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Heard by whoever runs it: `cargo test says_hello -- --ignored`.
    #[test]
    #[ignore]
    fn says_hello_until_the_end() {
        let started = std::time::Instant::now();
        Speaker::default().say("Hello, I am Rick.", "en-US").unwrap();
        assert!((Duration::from_millis(700)..Duration::from_secs(8)).contains(&started.elapsed()), "{:?}", started.elapsed());
    }

    #[test]
    fn a_language_without_a_voice_is_known() {
        assert!(!has_voice("xx-XX"));
        assert_eq!((main_part("pt-BR"), main_part("en")), ("pt", "en"));
    }
}
