//! What the voice needs, downloaded once, when the user turns it on. Each file has to be exactly the one that was
//! tried here: anything else is thrown away.

use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager};

pub const MODEL: &str = "parakeet.bin";
pub const DETECTOR: &str = "silero.bin";
/// Tells whether a sentence ended. Without it he still hears, so it is not part of `is_here`.
pub const TONE: &str = "smart-turn.onnx";
const LIBRARIES: &str = "libraries.zip";

struct Part { name: &'static str, address: &'static str, seal: &'static str, bytes: u64 }
const PARTS: &[Part] = &[
    Part { name: LIBRARIES, address: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip", seal: "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b", bytes: 9_168_428 },
    Part { name: DETECTOR, address: "https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin", seal: "2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987", bytes: 885_098 },
    Part { name: TONE, address: "https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx", seal: "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f", bytes: 8_679_182 },
    Part { name: MODEL, address: "https://huggingface.co/ggml-org/parakeet-GGUF/resolve/main/ggml-parakeet-tdt-0.6b-v3-q4_k.bin", seal: "8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e", bytes: 415_611_879 },
];
/// Of all that comes with the libraries, only these are kept.
fn is_needed(library: &str) -> bool {
    ["ggml.dll", "ggml-base.dll", "parakeet.dll", "whisper.dll"].contains(&library) || (library.starts_with("ggml-cpu-") && library.ends_with(".dll"))
}

static IS_STOPPED: AtomicBool = AtomicBool::new(false);
static IS_FETCHING: AtomicBool = AtomicBool::new(false);

pub fn folder(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|data| data.join("voice"))
}
/// The libraries come out last, so they being there means that everything is.
pub fn is_here(folder: &Path) -> bool {
    [MODEL, DETECTOR, "parakeet.dll"].iter().all(|name| folder.join(name).is_file())
}
/// A voice downloaded before a new part existed only lacks that one.
fn missing(folder: &Path) -> Vec<&'static Part> {
    PARTS.iter().filter(|part| !folder.join(if part.name == LIBRARIES { "parakeet.dll" } else { part.name }).is_file()).collect()
}
pub fn is_whole(folder: &Path) -> bool { missing(folder).is_empty() }
pub fn size() -> u64 { PARTS.iter().map(|part| part.bytes).sum() }

fn seal_of(path: &Path) -> std::io::Result<String> {
    let (mut file, mut seal, mut piece) = (File::open(path)?, Sha256::new(), vec![0; 1 << 20]);
    loop {
        let read = file.read(&mut piece)?;
        if read == 0 { return Ok(seal.finalize().iter().map(|byte| format!("{byte:02x}")).collect()) }
        seal.update(&piece[..read]);
    }
}
fn unpack(zip: &Path, folder: &Path) -> Result<(), String> {
    let mut zip = zip::ZipArchive::new(File::open(zip).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?;
    for at in 0..zip.len() {
        let mut inside = zip.by_index(at).map_err(|error| error.to_string())?;
        // Only the last name counts, so nothing in it can choose another folder.
        let name = inside.name().rsplit(['/', '\\']).next().unwrap_or_default().to_string();
        if is_needed(&name) { std::io::copy(&mut inside, &mut File::create(folder.join(&name)).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?; }
    }
    Ok(())
}

async fn fetch(part: &Part, folder: &Path, mut came: impl FnMut(u64)) -> Result<PathBuf, String> {
    let (path, half) = (folder.join(part.name), folder.join(format!("{}.part", part.name)));
    if path.is_file() && seal_of(&path).is_ok_and(|seal| seal == part.seal) { came(part.bytes); return Ok(path) }
    let mut answer = reqwest::get(part.address).await.and_then(|answer| answer.error_for_status()).map_err(|error| error.without_url().to_string())?;
    let mut file = File::create(&half).map_err(|error| error.to_string())?;
    while let Some(piece) = answer.chunk().await.map_err(|error| error.without_url().to_string())? {
        if IS_STOPPED.load(Ordering::Relaxed) { return Err("stopped".into()) }
        file.write_all(&piece).map_err(|error| error.to_string())?;
        came(piece.len() as u64);
    }
    drop(file);
    if seal_of(&half).map_err(|error| error.to_string())? != part.seal { return Err("it is not the file that was expected".into()) }
    std::fs::rename(&half, &path).map_err(|error| error.to_string())?;
    Ok(path)
}

async fn fetch_all(app: &AppHandle, folder: &Path) -> Result<(), String> {
    std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    let missing = missing(folder);
    let (all, mut done, mut told) = (missing.iter().map(|part| part.bytes).sum::<u64>().max(1), 0, u64::MAX);
    let mut came = |bytes: u64| {
        done += bytes;
        let percent = (done * 100 / all).min(100);
        if percent != told { told = percent; let _ = app.emit("rick-voice", serde_json::json!({ "kind": "fetching", "percent": percent })); }
    };
    for part in missing { fetch(part, folder, &mut came).await?; }
    let zip = folder.join(LIBRARIES);
    if zip.is_file() {
        unpack(&zip, folder)?;
        let _ = std::fs::remove_file(zip);
    }
    if is_here(folder) { Ok(()) } else { Err("something is missing".into()) }
}

/// Returns why it failed, or nothing. What was already whole is not downloaded again.
pub async fn get(app: &AppHandle) -> Option<String> {
    if IS_FETCHING.swap(true, Ordering::Relaxed) { return Some("already".into()) }
    IS_STOPPED.store(false, Ordering::Relaxed);
    let got = match folder(app) { Some(folder) => { let got = fetch_all(app, &folder).await; if got.is_err() { forget_halves(&folder) } got } None => Err("no folder".into()) };
    IS_FETCHING.store(false, Ordering::Relaxed);
    got.err()
}
pub fn stop() { IS_STOPPED.store(true, Ordering::Relaxed) }

fn forget_halves(folder: &Path) {
    for part in PARTS { let _ = std::fs::remove_file(folder.join(format!("{}.part", part.name))); }
}
/// Only the folder of the voice, which nothing else uses.
pub fn remove(folder: &Path) -> bool {
    std::fs::remove_dir_all(folder).is_ok() || !folder.exists()
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::SimpleFileOptions;

    #[test]
    fn only_the_needed_libraries_come_out_and_none_leaves_the_folder() {
        let root = std::env::temp_dir().join(format!("island-voice-{}", std::process::id()));
        let folder = root.join("voice");
        std::fs::create_dir_all(&folder).unwrap();
        let mut zip = zip::ZipWriter::new(File::create(root.join("a.zip")).unwrap());
        for name in ["Release/ggml.dll", "Release/ggml-cpu-x64.dll", "Release/whisper-cli.exe", "../../parakeet.dll", "Release/SDL2.dll"] { zip.start_file(name, SimpleFileOptions::default()).unwrap(); zip.write_all(b"x").unwrap() }
        zip.finish().unwrap();
        unpack(&root.join("a.zip"), &folder).unwrap();
        let mut names: Vec<_> = std::fs::read_dir(&folder).unwrap().flatten().map(|entry| entry.file_name().into_string().unwrap()).collect();
        names.sort();
        assert_eq!(names, ["ggml-cpu-x64.dll", "ggml.dll", "parakeet.dll"]);
        assert!(!is_here(&folder));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_voice_from_before_gets_only_the_part_it_lacks() {
        let folder = std::env::temp_dir().join(format!("island-voice-old-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        for name in [MODEL, DETECTOR, "parakeet.dll"] { std::fs::write(folder.join(name), "x").unwrap() }
        assert!(is_here(&folder));
        assert_eq!(missing(&folder).iter().map(|part| part.name).collect::<Vec<_>>(), [TONE]);
        std::fs::write(folder.join(TONE), "x").unwrap();
        assert!(is_whole(&folder));
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn every_part_comes_from_a_fixed_address_with_its_seal() {
        assert!(PARTS.iter().all(|part| part.address.starts_with("https://") && part.seal.len() == 64 && part.bytes > 0));
    }
}
