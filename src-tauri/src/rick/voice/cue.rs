//! The sounds Windows has for talking to it, for when the island cannot be seen.

use windows::core::HSTRING;
use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_FILENAME, SND_NODEFAULT};

pub fn cue(what: &str) {
    let file = match what { "on" => "Speech On", "off" => "Speech Off", "ask" => "Speech Disambiguation", "done" => "Speech Sleep", "unclear" => "Speech Misrecognition", _ => return };
    let folder = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".into());
    let _ = unsafe { PlaySoundW(&HSTRING::from(format!(r"{folder}\Media\{file}.wav")), None, SND_FILENAME | SND_ASYNC | SND_NODEFAULT) };
}
