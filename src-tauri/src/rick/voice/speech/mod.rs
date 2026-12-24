//! The voices Rick can speak with. Each one is a file of its own that fulfils the same contract, so another is one more
//! file here and one more line in `MAKERS`: the download, the choice and the page are the same for all.

pub mod commands;
mod player;
mod pocket_tts;
mod speaker;
mod stretch;
pub mod supertonic;
mod supertonic_text;
mod tied_program;
mod windows_voice;

use super::download::Part;
pub use speaker::Speaker;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

/// A voice ready to speak, kept open while the conversation goes on.
pub trait Mouth: Send {
    /// Samples a second.
    fn rate(&self) -> u32;
    /// Gives the sound as it is made. `give` returns false when nobody wants the rest.
    fn speak(&mut self, text: &str, give: &mut dyn FnMut(&[f32]) -> bool) -> Result<(), String>;
}

/// `kind` is "f" or "m", or empty when it is not known.
#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Voice { pub id: String, pub name: String, pub kind: &'static str }

pub struct Maker {
    pub id: &'static str,
    /// Downloaded once, when the user wants this voice. Empty when it is already in Windows.
    pub parts: &'static [Part],
    /// Those that speak this language, written as "pt-BR". None when it does not.
    pub voices: fn(language: &str) -> Vec<Voice>,
    pub open: fn(folder: &Path, voice: &str, language: &str) -> Result<Box<dyn Mouth>, String>,
}

/// In the order they are shown, from the best to the simplest.
pub const MAKERS: &[&Maker] = &[&pocket_tts::MAKER, &supertonic::MAKER, &windows_voice::MAKER];
/// Needs no download, so it speaks when the chosen one cannot.
const RESERVE: &Maker = &windows_voice::MAKER;

pub fn maker(id: &str) -> Option<&'static Maker> { MAKERS.iter().copied().find(|maker| maker.id == id) }

/// Apart from the folder of the hearing, which is taken away as a whole.
pub fn root(data: &Path) -> PathBuf { data.join("speech") }
pub fn folder(app: &AppHandle, maker: &Maker) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|data| root(&data).join(maker.id))
}

/// What the user chose. Without a voice, the first one of the maker.
#[derive(serde::Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Chosen { pub maker: String, pub voice: String }

/// "pt" of "pt-BR".
fn main_part(language: &str) -> &str { language.split('-').next().unwrap_or_default() }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_maker_is_known_by_its_own_name_and_the_reserve_needs_no_download() {
        for one in MAKERS { assert_eq!(MAKERS.iter().filter(|other| other.id == one.id).count(), 1, "{}", one.id) }
        assert!(maker(RESERVE.id).is_some_and(|reserve| reserve.parts.is_empty()));
        assert!(maker("nobody").is_none());
    }

    /// A voice that can be downloaded can be heard before, and says what is good and bad about it.
    #[test]
    fn whoever_adds_a_voice_also_adds_its_texts_and_its_samples() {
        let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src");
        for language in ["pt", "en"] {
            let texts = std::fs::read_to_string(source.join(format!("lang/{language}.js"))).unwrap();
            for maker in MAKERS {
                for text in ["name", "quality", "good", "bad"] { assert!(texts.contains(&format!("'speech.{}_{text}'", maker.id)), "{language}: speech.{}_{text}", maker.id) }
                if maker.parts.is_empty() { continue }
                for voice in (maker.voices)(language) { let sample = source.join(format!("voices/{}-{}-{language}.webm", maker.id, voice.id)); assert!(sample.is_file(), "{}", sample.display()) }
            }
        }
    }
}
