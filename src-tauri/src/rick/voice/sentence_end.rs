//! Tells by the tone whether a sentence ended or the person is only thinking, as someone listening would. The model is
//! Smart Turn, and it runs on the part of Windows that runs models, so nothing else is downloaded for it.

use super::spectrum::{Spectrum, BANDS, MOMENTS};
use super::windows_model::{Given, WindowsModel};
use std::path::Path;
use windows::core::Result;

/// Over this, the sentence ended.
const ENDED: f32 = 0.5;

pub struct SentenceEnd { model: WindowsModel, spectrum: Spectrum }

impl SentenceEnd {
    pub fn open(path: &Path) -> Result<Self> { Ok(SentenceEnd { model: WindowsModel::open(path)?, spectrum: Spectrum::new() }) }

    /// `sound` is everything said since the person began to speak.
    pub fn has_come(&self, sound: &[f32]) -> Result<bool> { Ok(self.chance(sound)? > ENDED) }

    fn chance(&self, sound: &[f32]) -> Result<f32> {
        let made = self.model.run(&[("input_features", Given::Floats(&self.spectrum.of(sound), &[1, BANDS, MOMENTS]))])?;
        Ok(made.first().copied().unwrap_or_default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `SMART_TURN` is the model and `SENTENCES` a folder with sentences in raw samples of 32 bits:
    /// `cargo test --release tells_ended -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn tells_ended_sentences_from_cut_ones() {
        let end = SentenceEnd::open(Path::new(&std::env::var_os("SMART_TURN").unwrap())).unwrap();
        let mut files: Vec<_> = std::fs::read_dir(std::env::var_os("SENTENCES").unwrap()).unwrap().flatten().map(|entry| entry.path()).filter(|path| path.extension().is_some_and(|kind| kind == "raw")).collect();
        files.sort();
        for file in files {
            let sound: Vec<f32> = std::fs::read(&file).unwrap().chunks_exact(4).map(|bytes| f32::from_le_bytes(bytes.try_into().unwrap())).collect();
            let started = std::time::Instant::now();
            let chance = end.chance(&sound).unwrap();
            println!("{chance:.3} {:>4} ms  {}", started.elapsed().as_millis(), file.file_stem().unwrap().to_string_lossy());
        }
    }
}
