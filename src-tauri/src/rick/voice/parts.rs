//! What hearing needs, downloaded once, when the user turns the voice on.

use super::download::{is_whole, Part};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const MODEL: &str = "parakeet.bin";
pub const DETECTOR: &str = "silero.bin";
/// Tells whether a sentence ended. Without it he still hears, so it is not part of `is_here`.
pub const TONE: &str = "smart-turn.onnx";
const LIBRARY: &str = "parakeet.dll";

pub const PARTS: &[Part] = &[
    Part::file(DETECTOR, "https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin", "2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987", 885_098),
    Part::file(TONE, "https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx", "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f", 8_679_182),
    Part::file(MODEL, "https://huggingface.co/ggml-org/parakeet-GGUF/resolve/main/ggml-parakeet-tdt-0.6b-v3-q4_k.bin", "8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e", 415_611_879),
    // Last, so the library being there means that the rest is too.
    Part { unpack: Some(is_needed), proof: LIBRARY, ..Part::file("libraries.zip", "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip", "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b", 9_168_428) },
];
/// Of all that comes with the libraries, only these are kept.
fn is_needed(library: &str) -> bool {
    ["ggml.dll", "ggml-base.dll", LIBRARY, "whisper.dll"].contains(&library) || (library.starts_with("ggml-cpu-") && library.ends_with(".dll"))
}

pub fn folder(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|data| data.join("voice"))
}
pub fn is_here(folder: &Path) -> bool {
    [MODEL, DETECTOR, LIBRARY].iter().all(|name| folder.join(name).is_file())
}
/// A voice from before a new part existed hears, but lacks that one.
pub fn lacks_something(folder: &Path) -> bool { is_here(folder) && !is_whole(folder, PARTS) }

#[cfg(test)]
mod tests {
    use super::super::download::missing;
    use super::*;

    #[test]
    fn a_voice_from_before_gets_only_the_part_it_lacks() {
        let folder = std::env::temp_dir().join(format!("island-voice-old-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        for name in [MODEL, DETECTOR, LIBRARY] { std::fs::write(folder.join(name), "x").unwrap() }
        assert!(lacks_something(&folder));
        assert_eq!(missing(&folder, PARTS).map(|part| part.name).collect::<Vec<_>>(), [TONE]);
        std::fs::write(folder.join(TONE), "x").unwrap();
        assert!(!lacks_something(&folder));
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn only_the_needed_libraries_are_kept() {
        assert_eq!(["ggml.dll", "ggml-cpu-x64.dll", "whisper-cli.exe", "SDL2.dll"].map(is_needed), [true, true, false, false]);
    }
}
