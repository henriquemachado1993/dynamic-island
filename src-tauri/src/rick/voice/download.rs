//! Downloads for the voice, to hear and to speak. Each file has to be exactly the one that was tried here: anything else
//! is thrown away.

use sha2::{Digest, Sha256};
use std::fs::File;
use std::future::Future;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// `unpack`: of a zip, which files are kept. The zip itself is not. `proof`: the file that shows that it is here.
pub struct Part { pub name: &'static str, pub address: &'static str, pub seal: &'static str, pub bytes: u64, pub unpack: Option<fn(&str) -> bool>, pub proof: &'static str }
impl Part {
    pub const fn file(name: &'static str, address: &'static str, seal: &'static str, bytes: u64) -> Self { Part { name, address, seal, bytes, unpack: None, proof: name } }
}

/// A connection that says nothing for this long has stopped.
const SPEAKS_WITHIN: Duration = Duration::from_secs(60);
const LOOKS_EVERY: Duration = Duration::from_millis(200);

static IS_STOPPED: AtomicBool = AtomicBool::new(false);
static IS_FETCHING: AtomicBool = AtomicBool::new(false);

pub fn missing(folder: &Path, parts: impl IntoIterator<Item = &'static Part>) -> impl Iterator<Item = &'static Part> { let folder = folder.to_path_buf(); parts.into_iter().filter(move |part| !folder.join(part.proof).is_file()) }
pub fn is_whole(folder: &Path, parts: impl IntoIterator<Item = &'static Part>) -> bool { missing(folder, parts).next().is_none() }
pub fn megabytes(parts: &[Part]) -> u64 { parts.iter().map(|part| part.bytes).sum::<u64>() / 1_000_000 }

fn seal_of(path: &Path) -> std::io::Result<String> {
    let (mut file, mut seal, mut piece) = (File::open(path)?, Sha256::new(), vec![0; 1 << 20]);
    loop {
        let read = file.read(&mut piece)?;
        if read == 0 { return Ok(seal.finalize().iter().map(|byte| format!("{byte:02x}")).collect()) }
        seal.update(&piece[..read]);
    }
}
pub fn is_sealed(path: &Path, seal: &str) -> bool { seal_of(path).is_ok_and(|found| found == seal) }
fn unpack(zip: &Path, folder: &Path, is_kept: fn(&str) -> bool) -> Result<(), String> {
    let mut zip = zip::ZipArchive::new(File::open(zip).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?;
    for at in 0..zip.len() {
        let mut inside = zip.by_index(at).map_err(|error| error.to_string())?;
        // Only the last name counts, so nothing in it can choose another folder.
        let name = inside.name().rsplit(['/', '\\']).next().unwrap_or_default().to_string();
        if is_kept(&name) { std::io::copy(&mut inside, &mut File::create(folder.join(&name)).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?; }
    }
    Ok(())
}

/// Waits for the next thing to come, but not after the user gave up, nor for a connection that went quiet without closing.
async fn heeding<T>(work: impl Future<Output = T>, is_stopped: impl Fn() -> bool, within: Duration) -> Result<T, String> {
    let (mut work, asked) = (std::pin::pin!(work), Instant::now());
    loop {
        if is_stopped() { return Err("stopped".into()) }
        if let Ok(came) = tokio::time::timeout(LOOKS_EVERY.min(within), &mut work).await { return Ok(came) }
        if asked.elapsed() >= within { return Err("the download went quiet".into()) }
    }
}
async fn next<T>(work: impl Future<Output = reqwest::Result<T>>) -> Result<T, String> {
    heeding(work, || IS_STOPPED.load(Ordering::Relaxed), SPEAKS_WITHIN).await?.map_err(|error| error.without_url().to_string())
}

async fn fetch(part: &Part, folder: &Path, mut came: impl FnMut(u64)) -> Result<PathBuf, String> {
    let (path, half) = (folder.join(part.name), folder.join(format!("{}.part", part.name)));
    if path.is_file() && seal_of(&path).is_ok_and(|seal| seal == part.seal) { came(part.bytes); return Ok(path) }
    let mut answer = next(reqwest::get(part.address)).await?.error_for_status().map_err(|error| error.without_url().to_string())?;
    let mut file = File::create(&half).map_err(|error| error.to_string())?;
    while let Some(piece) = next(answer.chunk()).await? {
        file.write_all(&piece).map_err(|error| error.to_string())?;
        came(piece.len() as u64);
    }
    drop(file);
    if seal_of(&half).map_err(|error| error.to_string())? != part.seal { return Err("it is not the file that was expected".into()) }
    std::fs::rename(&half, &path).map_err(|error| error.to_string())?;
    Ok(path)
}

/// `what` tells the page which of the downloads goes on.
async fn fetch_all(app: &AppHandle, what: &str, folder: &Path, parts: &[&'static Part]) -> Result<(), String> {
    std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    let missing: Vec<_> = missing(folder, parts.iter().copied()).collect();
    let (all, mut done, mut told) = (missing.iter().map(|part| part.bytes).sum::<u64>().max(1), 0, u64::MAX);
    let mut came = |bytes: u64| {
        done += bytes;
        let percent = (done * 100 / all).min(100);
        if percent != told { told = percent; let _ = app.emit("rick-voice", serde_json::json!({ "kind": "fetching", "what": what, "percent": percent })); }
    };
    for part in missing {
        let path = fetch(part, folder, &mut came).await?;
        let Some(is_kept) = part.unpack else { continue };
        unpack(&path, folder, is_kept)?;
        let _ = std::fs::remove_file(path);
    }
    if is_whole(folder, parts.iter().copied()) { Ok(()) } else { Err("something is missing".into()) }
}

/// One at a time. Returns why it failed, or nothing. What was already whole is not downloaded again.
pub async fn get(app: &AppHandle, what: &str, folder: Option<PathBuf>, parts: impl IntoIterator<Item = &'static Part>) -> Option<String> {
    let parts: Vec<_> = parts.into_iter().collect();
    if IS_FETCHING.swap(true, Ordering::Relaxed) { return Some("already".into()) }
    IS_STOPPED.store(false, Ordering::Relaxed);
    let got = match folder { Some(folder) => { let got = fetch_all(app, what, &folder, &parts).await; if got.is_err() { forget_halves(&folder, &parts) } got } None => Err("no folder".into()) };
    IS_FETCHING.store(false, Ordering::Relaxed);
    got.err()
}
pub fn stop() { IS_STOPPED.store(true, Ordering::Relaxed) }

fn forget_halves(folder: &Path, parts: &[&Part]) {
    for part in parts { let _ = std::fs::remove_file(folder.join(format!("{}.part", part.name))); }
}
/// Only a folder of the voice, which nothing else uses.
pub fn remove(folder: &Path) -> bool {
    std::fs::remove_dir_all(folder).is_ok() || !folder.exists()
}
/// Only some of the files, when the others are still used.
pub fn remove_parts(folder: &Path, parts: &[Part]) -> bool {
    parts.iter().map(|part| folder.join(part.proof)).all(|path| std::fs::remove_file(&path).is_ok() || !path.exists())
}

#[cfg(test)]
mod tests {
    use super::super::{parts, speech};
    use super::*;
    use zip::write::SimpleFileOptions;

    #[test]
    fn only_what_is_kept_comes_out_and_nothing_leaves_the_folder() {
        let root = std::env::temp_dir().join(format!("island-voice-{}", std::process::id()));
        let folder = root.join("voice");
        std::fs::create_dir_all(&folder).unwrap();
        let mut zip = zip::ZipWriter::new(File::create(root.join("a.zip")).unwrap());
        for name in ["Release/one.dll", "Release/other.exe", "../../two.dll"] { zip.start_file(name, SimpleFileOptions::default()).unwrap(); zip.write_all(b"x").unwrap() }
        zip.finish().unwrap();
        unpack(&root.join("a.zip"), &folder, |name| name.ends_with(".dll")).unwrap();
        let mut names: Vec<_> = std::fs::read_dir(&folder).unwrap().flatten().map(|entry| entry.file_name().into_string().unwrap()).collect();
        names.sort();
        assert_eq!(names, ["one.dll", "two.dll"]);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_connection_that_went_quiet_can_be_left_and_does_not_hold_the_next_download() {
        let wait = |is_stopped: bool, within| tauri::async_runtime::block_on(heeding(std::future::pending::<()>(), move || is_stopped, within));
        assert_eq!(wait(true, SPEAKS_WITHIN), Err("stopped".into()));
        assert_eq!(wait(false, Duration::from_millis(50)), Err("the download went quiet".into()));
        let slow = async { tokio::time::sleep(LOOKS_EVERY * 2).await; 7 };
        assert_eq!(tauri::async_runtime::block_on(heeding(slow, || false, SPEAKS_WITHIN)), Ok(7));
    }

    #[test]
    fn every_part_comes_from_a_fixed_address_with_its_seal() {
        let all = parts::PARTS.iter().chain(speech::MAKERS.iter().flat_map(|maker| maker.every_part()));
        for part in all { assert!(part.address.starts_with("https://") && part.seal.len() == 64 && part.bytes > 0, "{}", part.name) }
    }
}
