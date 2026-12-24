//! A model that runs on the part of Windows 11 that runs models, so nothing has to be downloaded to run it.

use std::path::Path;
use windows::core::{Interface, Result, HSTRING};
use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream, RandomAccessStreamReference};
use windows::AI::MachineLearning::{LearningModel, LearningModelBinding, LearningModelDevice, LearningModelDeviceKind, LearningModelSession, TensorFloat, TensorInt64Bit};
use windows_collections::IIterable;

/// How a file begins when it says that it is of format 10.
const NEWER_FORMAT: &[u8] = b"\x08\x0a";
const TAKEN_FORMAT: u8 = 9;
/// A set of operations that is only mentioned, among the last bytes of the file, and the newest version of it that is taken.
const NEWER_SET: &[u8] = b"ai.onnx.ml\x10\x05";
const TAKEN_SET: u8 = 4;
const LAST_BYTES: usize = 4096;

/// A file may say that it was made for a newer Windows than 11, though it uses nothing that 11 does not have.
fn lower_what_it_declares(model: &mut [u8]) {
    if model.starts_with(NEWER_FORMAT) { model[NEWER_FORMAT.len() - 1] = TAKEN_FORMAT }
    let from = model.len().saturating_sub(LAST_BYTES);
    let last = &mut model[from..];
    if let Some(at) = last.windows(NEWER_SET.len()).rposition(|bytes| bytes == NEWER_SET) { last[at + NEWER_SET.len() - 1] = TAKEN_SET }
}
fn read(path: &Path) -> Result<RandomAccessStreamReference> {
    let mut model = std::fs::read(path)?;
    lower_what_it_declares(&mut model);
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(&model)?;
    writer.StoreAsync()?.get()?;
    writer.DetachStream()?;
    RandomAccessStreamReference::CreateFromStream(&stream)
}

/// What a model takes: the numbers, and how many there are in each direction.
pub enum Given<'a> { Floats(&'a [f32], &'a [usize]), Wholes(&'a [i64], &'a [usize]) }

pub struct WindowsModel { session: LearningModelSession, gives: HSTRING }

impl WindowsModel {
    pub fn open(path: &Path) -> Result<Self> {
        let model = LearningModel::LoadFromStream(&read(path)?)?;
        let gives = model.OutputFeatures()?.GetAt(0)?.Name()?;
        let session = LearningModelSession::CreateFromModelOnDevice(&model, &LearningModelDevice::Create(LearningModelDeviceKind::Cpu)?)?;
        Ok(WindowsModel { session, gives })
    }

    pub fn run(&self, given: &[(&str, Given)]) -> Result<Vec<f32>> {
        let binding = LearningModelBinding::CreateFromSession(&self.session)?;
        let shape = |sizes: &[usize]| IIterable::from(sizes.iter().map(|size| *size as i64).collect::<Vec<_>>());
        for (name, given) in given {
            let name = HSTRING::from(*name);
            match given {
                Given::Floats(numbers, sizes) => binding.Bind(&name, &TensorFloat::CreateFromArray(&shape(sizes), numbers)?)?,
                Given::Wholes(numbers, sizes) => binding.Bind(&name, &TensorInt64Bit::CreateFromArray(&shape(sizes), numbers)?)?,
            }
        }
        let made = self.session.Evaluate(&binding, &HSTRING::new())?.Outputs()?.Lookup(&self.gives)?.cast::<TensorFloat>()?.GetAsVectorView()?;
        let mut numbers = vec![0.0; made.Size()? as usize];
        made.GetMany(0, &mut numbers)?;
        Ok(numbers)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_is_too_new_is_lowered() {
        let lowered = |bytes: &[u8]| { let mut model = bytes.to_vec(); lower_what_it_declares(&mut model); model };
        assert_eq!(lowered(b"\x08\x0a...ai.onnx.ml\x10\x05."), b"\x08\x09...ai.onnx.ml\x10\x04.");
        assert_eq!(lowered(b"\x08\x08.\x08\x0a.ai.onnx.ml\x10\x03"), b"\x08\x08.\x08\x0a.ai.onnx.ml\x10\x03");
        assert_eq!(lowered(b""), b"");
    }
}
