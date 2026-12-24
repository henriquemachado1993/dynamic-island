//! Pocket TTS, of Kyutai: the most natural one, and it speaks while it still thinks. It is a program of its own, which
//! answers only this computer and ends with the conversation.

use super::super::download::Part;
use super::tied_program::TiedProgram;
use super::{main_part, Maker, Mouth, Voice};
use std::net::TcpListener;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc::{channel, Sender};
use std::time::{Duration, Instant};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

pub const MAKER: Maker = Maker { id: "pocket", parts: PARTS, voices, open };
const PROGRAM: &str = "pocket-tts.exe";
/// Each language is another model. Only this one was tried.
const LANGUAGE: &str = "pt";
const RATE: u32 = 24_000;
const WAV_HEADER: usize = 44;
const OPENS_WITHIN: Duration = Duration::from_secs(20);
const ASKS_EVERY: Duration = Duration::from_millis(50);
/// What the program needs to know about the model, with the folder of the files to fill in.
const SETTINGS: &str = include_str!("pocket_tts.yaml");

macro_rules! model { ($file:literal) => { concat!("https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages/portuguese/", $file) } }
const PARTS: &[Part] = &[
    Part { unpack: Some(|name| name == PROGRAM), proof: PROGRAM, ..Part::file("program.zip", "https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/pocket-tts-3.3.0-x86_64-pc-windows-msvc.zip", "98753041f2e65744b989776f87bccb93f1f574a08afe1890c5427ec94cd6309c", 7_914_990) },
    Part::file("tokenizer.json", model!("tokenizer.json"), "b33e269f7f042a763080d71ba087d74d2f6759674b238a723c028e436b1a25ab", 247_014),
    Part::file("alba.safetensors", model!("embeddings/alba.safetensors"), "494d52b7f3b91ed4ff3dec90b44a7f985194485cf5c46cf903867ae8fdc6d2aa", 6_244_152),
    Part::file("vera.safetensors", model!("embeddings/vera.safetensors"), "8f802122e2970eb3ae7f193ba3b6604f8da3cc4d59f932e5b30a6fae995dfdeb", 6_686_520),
    Part::file("charles.safetensors", model!("embeddings/charles.safetensors"), "26654297467c0a3541a37c8e64be9cbad7a78d86bc8f8b51e58874e7eecfd800", 6_195_000),
    Part::file("marius.safetensors", model!("embeddings/marius.safetensors"), "9f6cc305d08f6652aa15ff0ac17c216bcd17a3fe50432afc0bcab6cd4573cbdd", 6_244_152),
    Part::file("model.safetensors", model!("model.safetensors"), "28e20f32515ba8bd0eaec69671f11f8921414fcdc375aa072fa09f46cc1057c5", 219_029_196),
];
/// Only recordings given for free use, also in what is sold. "Rafael", the usual one in Portuguese, has no known origin,
/// and "Cosette" and "Jean" may not be used in what is sold.
const VOICES: [(&str, &str, &str); 4] = [("alba", "Alba", "f"), ("vera", "Vera", "f"), ("charles", "Charles", "m"), ("marius", "Marius", "m")];

fn voices(language: &str) -> Vec<Voice> {
    if main_part(language) != LANGUAGE { return vec![] }
    VOICES.iter().map(|(id, name, kind)| Voice { id: (*id).into(), name: (*name).into(), kind }).collect()
}

struct PocketMouth { _program: TiedProgram, address: String }

/// Inside quotes in the settings, where only another quote would end them.
fn settings_for(folder: &Path) -> String { SETTINGS.replace("{folder}", &folder.to_string_lossy().replace('\\', "/").replace('\'', "''")) }

fn open(folder: &Path, voice: &str, _: &str) -> Result<Box<dyn Mouth>, String> {
    let voice = VOICES.iter().find(|(id, ..)| *id == voice).unwrap_or(&VOICES[0]).0;
    let settings = folder.join("settings.yaml");
    std::fs::write(&settings, settings_for(folder)).map_err(|error| error.to_string())?;
    // Windows chooses a port that is free, and it is given back for the program to use.
    let port = TcpListener::bind("127.0.0.1:0").and_then(|free| free.local_addr()).map_err(|error| error.to_string())?.port();
    let mut command = Command::new(folder.join(PROGRAM));
    command.args(["serve", "--quantize", "--host", "127.0.0.1", "--port"]).arg(port.to_string()).arg("--config").arg(settings).arg("--default-voice").arg(folder.join(format!("{voice}.safetensors")));
    // Everything it needs is in the folder, so it has no reason to look for anything outside.
    command.env("HF_HUB_OFFLINE", "1").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
    let mut program = TiedProgram::start(&mut command)?;
    let address = format!("http://127.0.0.1:{port}");
    let asked = Instant::now();
    while !is_ready(&address) {
        if let Ok(Some(ending)) = program.child.try_wait() { return Err(format!("the program ended: {ending}")) }
        if asked.elapsed() > OPENS_WITHIN { return Err("it took too long to open".into()) }
        std::thread::sleep(ASKS_EVERY);
    }
    Ok(Box::new(PocketMouth { _program: program, address }))
}

/// Work for the internet part, done from a thread of its own: see `minds/web.rs`.
fn away<T: Send + 'static>(work: impl std::future::Future<Output = T> + Send + 'static) -> std::thread::JoinHandle<T> {
    std::thread::spawn(move || tauri::async_runtime::block_on(work))
}
fn is_ready(address: &str) -> bool {
    let health = reqwest::Client::new().get(format!("{address}/health")).timeout(Duration::from_secs(1));
    away(async move { health.send().await.is_ok_and(|answer| answer.status().is_success()) }).join().unwrap_or(false)
}
/// As a form of a page writes it.
fn in_form(text: &str) -> String {
    text.bytes().map(|byte| if byte.is_ascii_alphanumeric() { char::from(byte).to_string() } else { format!("%{byte:02X}") }).collect()
}

/// Bytes come cut anywhere, even in the middle of a sample.
#[derive(Default)]
struct Samples { skipped: usize, half: Option<u8> }
impl Samples {
    fn take(&mut self, bytes: &[u8]) -> Vec<f32> {
        let header = (WAV_HEADER - self.skipped).min(bytes.len());
        self.skipped += header;
        let whole: Vec<u8> = self.half.take().into_iter().chain(bytes[header..].iter().copied()).collect();
        if whole.len() % 2 == 1 { self.half = whole.last().copied() }
        whole.chunks_exact(2).map(|pair| i16::from_le_bytes([pair[0], pair[1]]) as f32 / 32768.0).collect()
    }
}

async fn fetch(address: String, text: String, tell: Sender<Vec<u8>>) -> Result<(), String> {
    let request = reqwest::Client::new().post(format!("{address}/tts")).header("content-type", "application/x-www-form-urlencoded").body(format!("text={}", in_form(&text)));
    let mut answer = request.send().await.and_then(|answer| answer.error_for_status()).map_err(|error| error.without_url().to_string())?;
    while let Some(bytes) = answer.chunk().await.map_err(|error| error.without_url().to_string())? {
        // Nobody listens any more. Leaving closes the connection, and the program stops there.
        if tell.send(bytes.to_vec()).is_err() { return Ok(()) }
    }
    Ok(())
}

impl Mouth for PocketMouth {
    fn rate(&self) -> u32 { RATE }
    fn speak(&mut self, text: &str, give: &mut dyn FnMut(&[f32]) -> bool) -> Result<(), String> {
        let (tell, told) = channel();
        let fetching = away(fetch(self.address.clone(), text.into(), tell));
        let mut samples = Samples::default();
        for bytes in &told { if !give(&samples.take(&bytes)) { break } }
        drop(told);
        fetching.join().map_err(|_| "it stopped in the middle")?
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sound_is_the_same_however_its_bytes_are_cut() {
        let mut wav = vec![9; WAV_HEADER];
        wav.extend((0..500_i16).flat_map(i16::to_le_bytes));
        let heard = |size: usize| { let mut samples = Samples::default(); wav.chunks(size).flat_map(|bytes| samples.take(bytes)).collect::<Vec<_>>() };
        assert_eq!(heard(7), heard(wav.len()));
        assert_eq!(heard(7).len(), 500);
    }

    #[test]
    fn a_folder_with_quotes_and_accents_stays_whole_in_the_settings() {
        let settings = settings_for(Path::new(r"C:\Users\João D'Ávila\speech\pocket"));
        assert!(settings.contains("weights_path: 'C:/Users/João D''Ávila/speech/pocket/model.safetensors'"));
        assert!(!settings.contains("hf://") && !settings.contains("{folder}"));
    }

    #[test]
    fn text_goes_whole_in_the_form() { assert_eq!(in_form("Olá & até=9"), "Ol%C3%A1%20%26%20at%C3%A9%3D9") }

    #[test]
    fn each_voice_has_its_file_and_only_portuguese_is_spoken() {
        for (id, ..) in VOICES { assert!(PARTS.iter().any(|part| part.name == format!("{id}.safetensors"))) }
        assert_eq!((voices("pt-BR").len(), voices("en-US").len()), (4, 0));
    }
}
