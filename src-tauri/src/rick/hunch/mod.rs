//! Understands short requests on this computer, before any AI of the internet is asked: "it is too loud", "how much is
//! left on the timer". A small model tells which of a closed list of intents the words are nearest to, and how sure it
//! is. It never writes anything and does nothing: the page decides what an intent means (`src/rick/hunch/`).
//!
//! Nothing is downloaded until the user asks for it. What comes is the model as its makers publish it, and it is cut here
//! to the words of Portuguese and English (`cut.rs`).

pub mod commands;
mod cut;
mod head;
mod program;
mod runner;

pub use program::{run, HUNCH_FLAG};

use super::voice::download::{is_sealed, Part};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

/// What runs a model: the part of Windows that does it, or a library that is downloaded with it.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Engine { Windows, Library }

pub struct Model {
    pub id: &'static str,
    /// As they are published. They leave after the cut.
    pub parts: &'static [Part],
    recipe: &'static [u8],
    /// What is left by the cut, with the seal of each file.
    made: &'static [(&'static str, &'static str)],
    /// What stays on the disk, in megabytes.
    pub stays: u64,
    /// What its makers ask to go with it.
    notice: &'static str,
    engine: Engine,
    /// How its makers want a request to be written.
    prompt: &'static str,
    /// What was learned from the examples of the island.
    head: &'static [u8],
}

/// While they wait to be cut.
const WHOLE: &str = "whole";
const LIBRARY: &str = "onnxruntime.dll";
macro_rules! e5 { ($file:literal) => { concat!("https://huggingface.co/Xenova/multilingual-e5-base/resolve/1ec9243030a27d1a115d5c340572074c125b58b2/", $file) } }
macro_rules! gemma { ($file:literal) => { concat!("https://huggingface.co/onnx-community/embeddinggemma-300m-ONNX/resolve/5090578d9565bb06545b4552f76e6bc2c93e4a66/", $file) } }
/// Released under MIT.
const E5: &[Part] = &[
    Part::file("tokenizer.json", e5!("tokenizer.json"), "62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626", 17_082_660),
    Part::file("model_quantized.onnx", e5!("onnx/model_quantized.onnx"), "df7a9a29309e3ad491e1783adf8baee710262cc06079c7cbab63c630277fac94", 278_647_662),
];
/// Under the Gemma Terms of Use. The library is of Microsoft, under MIT.
const GEMMA: &[Part] = &[
    Part::file("tokenizer.json", gemma!("tokenizer.json"), "4dda02faaf32bc91031dc8c88457ac272b00c1016cc679757d1c441b248b9c47", 20_323_312),
    Part::file("model_q4.onnx", gemma!("onnx/model_q4.onnx"), "ad1dfee81a70f7944b9b9d1cc6e48075b832881cf33fab2f2b248be78f3f0043", 519_322),
    Part::file("model_q4.onnx_data", gemma!("onnx/model_q4.onnx_data"), "599962c3143b040de2dd05e5975be3e9091dd067cacc6a8f7186e3203bab9e02", 196_725_760),
    Part { unpack: Some(|name| name == LIBRARY), proof: LIBRARY, ..Part::file("library.zip", "https://github.com/microsoft/onnxruntime/releases/download/v1.30.0/onnxruntime-win-x64-1.30.0.zip", "c6ba983baf5681af108599675d2a89c2d145512d02de28aed0bff177cd0ba949", 82_645_522) },
];

/// The one that is recommended comes first.
pub const MODELS: &[Model] = &[
    Model { id: "gemma", parts: GEMMA, recipe: include_bytes!("gemma.cut"), made: &[("model.onnx", "45d182ec1b3cbc01001dee46634f5c7795116bbd9a1ef40b9cb6753eb67d3323"), ("model_q4.onnx_data", "9a0d627efd81ba87fdec935fbb9d9004d2bb47b431bea6e45a9c03d49fb02ed9"), ("tokenizer.json", "b11f08ca7195d5ef08e7d0a2920303a3acf7d2423d28e1ac6b9b8863e1127a81"), (LIBRARY, "7e39e2bdbba836d98071ef28620735ba36a47c554cf794585269aecc50fab0da")], stays: 135, notice: include_str!("gemma_notice.txt"), engine: Engine::Library, prompt: "task: classification | query: ", head: include_bytes!("gemma.head") },
    Model { id: "e5", parts: E5, recipe: include_bytes!("e5.cut"), made: &[("model.onnx", "1ba59e9d962e323a96144b9c0dfd2f56372560d62c9ba610a18a5e0d0f45e011"), ("tokenizer.json", "1e0fc8684af7926e33e76d18def6930284ec5fe115c28ab7f99f40cbcdb7f711")], stays: 111, notice: "", engine: Engine::Windows, prompt: "query: ", head: include_bytes!("e5.head") },
];
pub fn model(id: &str) -> Option<&'static Model> { MODELS.iter().find(|model| model.id == id) }

pub fn folder(app: &AppHandle, model: &Model) -> Option<PathBuf> { app.path().app_local_data_dir().ok().map(|data| data.join("hunch").join(model.id)) }
/// The notice is written last, so it shows that all the rest is whole.
const NOTICE: &str = "NOTICE.txt";
fn is_here(folder: &Path) -> bool { folder.join(NOTICE).is_file() }

/// Cuts what was downloaded, and takes it only if it is exactly what was tried here. In a program apart, because reading
/// the list of words takes some hundreds of megabytes for a moment.
fn make(folder: &Path, model: &Model) -> Result<(), String> {
    let whole = folder.join(WHOLE);
    program::cut_apart(folder, model)?;
    if model.engine == Engine::Library { std::fs::rename(whole.join(LIBRARY), folder.join(LIBRARY)).map_err(|error| error.to_string())? }
    if let Some((name, _)) = model.made.iter().find(|(name, seal)| !is_sealed(&folder.join(name), seal)) { return Err(format!("{name} is not what was expected")) }
    let _ = std::fs::remove_dir_all(whole);
    std::fs::write(folder.join(NOTICE), model.notice).map_err(|error| error.to_string())
}
