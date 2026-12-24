//! The voices that come with Windows. Free, already here, and the reserve of all the others.

use super::{main_part, Maker, Mouth, Voice};
use std::path::Path;
use windows::core::{Result, HSTRING};
use windows::Media::SpeechSynthesis::{SpeechAppendedSilence, SpeechSynthesizer, VoiceGender, VoiceInformation};
use windows::Storage::Streams::DataReader;

pub const MAKER: Maker = Maker { id: "windows", parts: &[], packs: &[], voices, open };
const PIECE: usize = 4096;

/// First the voices of that country, and then the others of the same language.
fn spoken(language: &str) -> Vec<VoiceInformation> {
    let speaks = |voice: &VoiceInformation| voice.Language().map(|speaks| speaks.to_string()).unwrap_or_default();
    let mut found: Vec<_> = SpeechSynthesizer::AllVoices().into_iter().flatten().filter(|voice| main_part(&speaks(voice)).eq_ignore_ascii_case(main_part(language))).collect();
    found.sort_by_key(|voice| !speaks(voice).eq_ignore_ascii_case(language));
    found
}
fn voices(language: &str) -> Vec<Voice> {
    spoken(language).iter().filter_map(|voice| {
        let name = voice.DisplayName().ok()?.to_string();
        let kind = if voice.Gender().ok()? == VoiceGender::Female { "f" } else { "m" };
        Some(Voice { id: name.clone(), name: name.trim_start_matches("Microsoft ").into(), kind })
    }).collect()
}

struct WindowsMouth { synthesizer: SpeechSynthesizer, rate: u32 }

fn open(_: &Path, voice: &str, language: &str) -> std::result::Result<Box<dyn Mouth>, String> {
    let all = spoken(language);
    let named = all.iter().find(|one| one.DisplayName().is_ok_and(|name| name == voice));
    let voice = named.or(all.first()).ok_or("Windows has no voice in this language")?;
    let ready = || -> Result<WindowsMouth> {
        let synthesizer = SpeechSynthesizer::new()?;
        synthesizer.SetVoice(voice)?;
        // Otherwise almost a second of nothing follows the last word, and he does not hear during it.
        synthesizer.Options()?.SetAppendedSilence(SpeechAppendedSilence::Min)?;
        let mut mouth = WindowsMouth { synthesizer, rate: 0 };
        // Each voice has a rate of its own, which only its sound says.
        mouth.rate = sound_in(&mouth.make(".")?).map_or(16_000, |(rate, _)| rate);
        Ok(mouth)
    };
    ready().map(|mouth| Box::new(mouth) as Box<dyn Mouth>).map_err(|error| error.message())
}

/// The rate and the samples of a WAV file in 16 bits.
fn sound_in(wav: &[u8]) -> Option<(u32, Vec<f32>)> {
    let number = |at: usize| Some(u32::from_le_bytes(wav.get(at..at + 4)?.try_into().ok()?));
    let (rate, mut at) = (number(24)?, 12);
    while wav.get(at..at + 4)? != b"data" { at += 8 + number(at + 4)? as usize }
    Some((rate, wav[at + 8..].chunks_exact(2).map(|pair| i16::from_le_bytes([pair[0], pair[1]]) as f32 / 32768.0).collect()))
}

impl WindowsMouth {
    fn make(&self, text: &str) -> Result<Vec<u8>> {
        let stream = self.synthesizer.SynthesizeTextToStreamAsync(&HSTRING::from(text))?.get()?;
        let size = stream.Size()? as u32;
        let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        reader.LoadAsync(size)?.get()?;
        let mut wav = vec![0; size as usize];
        reader.ReadBytes(&mut wav)?;
        Ok(wav)
    }
}
impl Mouth for WindowsMouth {
    fn rate(&self) -> u32 { self.rate }
    fn speak(&mut self, text: &str, give: &mut dyn FnMut(&[f32]) -> bool) -> std::result::Result<(), String> {
        let (_, sound) = sound_in(&self.make(text).map_err(|error| error.message())?).ok_or("no sound came")?;
        sound.chunks(PIECE).all(give);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_samples_are_found_after_other_parts_of_the_file() {
        let mut wav = b"RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0".to_vec();
        wav.extend(22_050_u32.to_le_bytes());
        wav.extend([0; 8]);
        wav.extend(b"LIST\x02\0\0\0abdata\x04\0\0\0\0\0\0\x40");
        assert_eq!(sound_in(&wav), Some((22_050, vec![0.0, 0.5])));
        assert_eq!(sound_in(b"RIFF"), None);
    }

    #[test]
    fn a_language_without_a_voice_is_known() {
        assert!(voices("xx-XX").is_empty());
        assert!(open(Path::new(""), "", "xx-XX").is_err());
    }
}
