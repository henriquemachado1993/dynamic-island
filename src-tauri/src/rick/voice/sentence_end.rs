//! Tells by the tone whether a sentence ended or the person is only thinking, as someone listening would. The model is
//! Smart Turn, and it runs on the part of Windows that runs models, so nothing else is downloaded for it.

use super::spectrum::{Spectrum, BANDS, MOMENTS};
use std::path::Path;
use windows::core::{Interface, Result, HSTRING};
use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream, RandomAccessStreamReference};
use windows::AI::MachineLearning::{LearningModel, LearningModelBinding, LearningModelDevice, LearningModelDeviceKind, LearningModelSession, TensorFloat};
use windows_collections::IIterable;

/// Over this, the sentence ended.
const ENDED: f32 = 0.5;

/// The file says that it was made for a newer Windows than 11, though it uses nothing that 11 does not have: the format
/// of the file, and a set of operations that it only mentions. Each is lowered to the newest one that Windows 11 takes.
const LOWERED: [(&[u8], u8); 2] = [(b"\x08\x0a", 9), (b"ai.onnx.ml\x10\x05", 4)];

fn read(path: &Path) -> Result<RandomAccessStreamReference> {
    let mut model = std::fs::read(path)?;
    for (declared, taken) in LOWERED {
        if let Some(at) = model.windows(declared.len()).position(|bytes| bytes == declared) { model[at + declared.len() - 1] = taken }
    }
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(&model)?;
    writer.StoreAsync()?.get()?;
    writer.DetachStream()?;
    RandomAccessStreamReference::CreateFromStream(&stream)
}

pub struct SentenceEnd { session: LearningModelSession, takes: HSTRING, gives: HSTRING, spectrum: Spectrum }

impl SentenceEnd {
    pub fn open(model: &Path) -> Result<Self> {
        let model = LearningModel::LoadFromStream(&read(model)?)?;
        let (takes, gives) = (model.InputFeatures()?.GetAt(0)?.Name()?, model.OutputFeatures()?.GetAt(0)?.Name()?);
        let session = LearningModelSession::CreateFromModelOnDevice(&model, &LearningModelDevice::Create(LearningModelDeviceKind::Cpu)?)?;
        Ok(SentenceEnd { session, takes, gives, spectrum: Spectrum::new() })
    }

    /// `sound` is everything said since the person began to speak.
    pub fn has_come(&self, sound: &[f32]) -> Result<bool> { Ok(self.chance(sound)? > ENDED) }

    fn chance(&self, sound: &[f32]) -> Result<f32> {
        let shape = IIterable::from(vec![1, BANDS as i64, MOMENTS as i64]);
        let binding = LearningModelBinding::CreateFromSession(&self.session)?;
        binding.Bind(&self.takes, &TensorFloat::CreateFromArray(&shape, &self.spectrum.of(sound))?)?;
        self.session.Evaluate(&binding, &HSTRING::new())?.Outputs()?.Lookup(&self.gives)?.cast::<TensorFloat>()?.GetAsVectorView()?.GetAt(0)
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
