//! Opens a model with what runs it, and turns a text into its meaning.

use super::head::{Guess, Head};
use super::{Engine, Model, LIBRARY};
use crate::rick::voice::windows_model::{Given, WindowsModel};
use std::path::Path;
use tokenizers::Tokenizer;

/// More threads would take from a game, for some milliseconds.
const THREADS: usize = 4;
/// Longer than any order: what is longer goes to an AI.
pub const LONGEST: usize = 160;

enum Mind { Windows(WindowsModel), Library { session: ort::session::Session, _all: ort::environment::Environment } }
pub struct Runner { mind: Mind, words: Tokenizer, head: Head, prompt: &'static str }

fn plainly(error: impl std::fmt::Display) -> String { error.to_string() }

impl Runner {
    pub fn open(folder: &Path, model: &Model) -> Result<Self, String> {
        let file = folder.join("model.onnx");
        let mind = match model.engine {
            Engine::Windows => Mind::Windows(WindowsModel::open(&file).map_err(|error| error.message())?),
            Engine::Library => {
                let all = ort::init_from(folder.join(LIBRARY)).map_err(plainly)?.with_telemetry(false).build().map_err(plainly)?;
                let session = ort::session::Session::builder(&all).map_err(plainly)?.with_intra_threads(THREADS).map_err(plainly)?.commit_from_file(&file).map_err(plainly)?;
                Mind::Library { session, _all: all }
            }
        };
        let words = Tokenizer::from_file(folder.join("tokenizer.json")).map_err(plainly)?;
        Ok(Runner { mind, words, head: Head::read(model.head).ok_or("what it learned is broken")?, prompt: model.prompt })
    }

    pub fn guess(&mut self, text: &str) -> Result<Option<Guess>, String> {
        if text.trim().is_empty() || text.chars().count() > LONGEST { return Ok(None) }
        let meaning = self.meaning(text)?;
        Ok(self.head.guess(&meaning))
    }

    fn meaning(&mut self, text: &str) -> Result<Vec<f32>, String> {
        let words = self.words.encode(format!("{}{text}", self.prompt), true).map_err(plainly)?;
        let ids: &[i64] = &words.get_ids().iter().map(|id| i64::from(*id)).collect::<Vec<_>>();
        let (every, sizes) = (vec![1i64; ids.len()], [1, ids.len()]);
        match &mut self.mind {
            Mind::Windows(model) => Ok(middle_of(&model.run(&[("input_ids", Given::Wholes(ids, &sizes)), ("attention_mask", Given::Wholes(&every, &sizes))]).map_err(|error| error.message())?, ids.len())),
            Mind::Library { session, .. } => {
                let given = |numbers: Vec<i64>| ort::value::Tensor::from_array((sizes, numbers)).map_err(plainly);
                let made = session.run(ort::inputs!["input_ids" => given(ids.to_vec())?, "attention_mask" => given(every)?]).map_err(plainly)?;
                let (_, meaning) = made.get("sentence_embedding").ok_or("it gave no meaning")?.try_extract_tensor::<f32>().map_err(plainly)?;
                Ok(meaning.to_vec())
            }
        }
    }
}

/// One meaning for each piece of the text, brought together in one for all of it.
fn middle_of(numbers: &[f32], pieces: usize) -> Vec<f32> {
    let size = numbers.len() / pieces.max(1);
    let mut middle = vec![0.0; size];
    for piece in numbers.chunks_exact(size.max(1)) { for (sum, number) in middle.iter_mut().zip(piece) { *sum += number / pieces as f32 } }
    middle
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_pieces_become_one() { assert_eq!(middle_of(&[1.0, 2.0, 3.0, 6.0], 2), [2.0, 4.0]) }

    /// The meaning of each text, for `scripts/hunch/teach.js` to learn from: exactly as the island sees it.
    #[test]
    #[ignore]
    fn real_meanings() {
        let given = |name: &str| std::env::var(name).unwrap();
        let mut runner = Runner::open(Path::new(&given("ISLAND_HUNCH_FOLDER")), super::super::model(&given("ISLAND_HUNCH")).unwrap()).unwrap();
        let texts: Vec<String> = serde_json::from_slice(&std::fs::read(given("ISLAND_TEXTS")).unwrap()).unwrap();
        let numbers: Vec<u8> = texts.iter().flat_map(|text| runner.meaning(text).unwrap()).flat_map(f32::to_le_bytes).collect();
        std::fs::write(given("ISLAND_MEANINGS"), numbers).unwrap();
    }

    /// With what was downloaded in a folder for each model: ISLAND_WHOLE_MODELS=... cargo test real_hunches -- --ignored --nocapture
    #[test]
    #[ignore]
    fn real_hunches() {
        let source = std::path::PathBuf::from(std::env::var("ISLAND_WHOLE_MODELS").unwrap());
        for model in super::super::MODELS {
            let folder = source.join(model.id);
            super::super::cut::cut(model.recipe, &folder.join(super::super::WHOLE), &folder).unwrap();
            for (name, seal) in model.made { assert!(crate::rick::voice::download::is_sealed(&folder.join(name), seal), "{} {name}", model.id) }
            let mut runner = Runner::open(&folder, model).unwrap();
            for (text, wanted) in [("aumenta o volume", "volume.up"), ("quanto falta no timer", "timer.look"), ("turn the volume down", "volume.down"), ("quem falou comigo", "messages.look"), ("que horas são", "time.look")] {
                let guess = runner.guess(text).unwrap().unwrap();
                println!("{} {text}: {guess:?}", model.id);
                assert_eq!(guess.intent, wanted, "{} {text}", model.id);
            }
        }
    }
}
