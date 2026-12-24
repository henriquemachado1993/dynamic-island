//! Supertonic 3, of Supertone: a smaller download with ten voices. It runs on the part of Windows that runs models, in a
//! program apart (this same executable, started with a mark), so its memory goes away with the conversation.

use super::super::download::Part;
use super::super::windows_model::{Given, WindowsModel};
use super::supertonic_text::{numbers, sentences};
use super::tied_program::TiedProgram;
use super::{main_part, Maker, Mouth, Voice};
use std::io::{BufRead, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{ChildStdin, ChildStdout, Command, Stdio};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

pub const MAKER: Maker = Maker { id: "supertonic", parts: PARTS, packs: &[], voices, open };
pub const MOUTH_FLAG: &str = "--rick-mouth";
const LANGUAGES: [&str; 2] = ["pt", "en"];
/// In the order of `voice.bin`.
const VOICES: [&str; 10] = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"];
const RATE: u32 = 44_100;
/// More steps take longer, and with these he is understood just as well.
const STEPS: usize = 5;
/// The usual pace of its makers.
const PACE: f32 = 1.05;
/// Numbers in each moment of the drawing of the sound, and samples it becomes.
const DEPTH: usize = 144;
const MOMENT: usize = 3072;
const BETWEEN_SENTENCES: usize = RATE as usize / 5;

macro_rules! model { ($file:literal) => { concat!("https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/", $file) } }
const PARTS: &[Part] = &[
    Part::file("unicode_indexer.bin", model!("unicode_indexer.bin"), "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30", 262_144),
    Part::file("voice.bin", model!("voice.bin"), "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8", 517_168),
    Part::file("duration.onnx", model!("duration_predictor.int8.onnx"), "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db", 3_700_147),
    Part::file("vocoder.onnx", model!("vocoder.int8.onnx"), "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152", 25_991_073),
    Part::file("text.onnx", model!("text_encoder.int8.onnx"), "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff", 36_416_150),
    Part::file("drawing.onnx", model!("vector_estimator.int8.onnx"), "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd", 78_400_833),
];

fn voices(language: &str) -> Vec<Voice> {
    if !LANGUAGES.contains(&main_part(language)) { return vec![] }
    VOICES.iter().map(|name| Voice { id: (*name).into(), name: (*name).into(), kind: if name.starts_with('F') { "f" } else { "m" } }).collect()
}

/* ---------- on the side of the island ---------- */

struct SupertonicMouth { _program: TiedProgram, orders: ChildStdin, told: ChildStdout }

fn open(folder: &Path, voice: &str, language: &str) -> Result<Box<dyn Mouth>, String> {
    let mut command = Command::new(std::env::current_exe().map_err(|error| error.to_string())?);
    command.arg(MOUTH_FLAG).arg(folder).args([voice, main_part(language)]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
    let mut program = TiedProgram::start(&mut command)?;
    let (orders, told) = (program.child.stdin.take().ok_or("no way in")?, program.child.stdout.take().ok_or("no way out")?);
    let mut mouth = SupertonicMouth { _program: program, orders, told };
    // Says nothing, once, when it is ready.
    if mouth.hear()?.is_empty() { Ok(Box::new(mouth)) } else { Err("it spoke before being asked".into()) }
}

impl SupertonicMouth {
    /// The next piece of sound, or an empty one at the end of what was asked.
    fn hear(&mut self) -> Result<Vec<f32>, String> {
        let mut size = [0; 4];
        self.told.read_exact(&mut size).map_err(|_| "the program ended")?;
        let mut bytes = vec![0; u32::from_le_bytes(size) as usize * 4];
        self.told.read_exact(&mut bytes).map_err(|_| "the program ended")?;
        Ok(bytes.chunks_exact(4).map(|four| f32::from_le_bytes([four[0], four[1], four[2], four[3]])).collect())
    }
}
impl Mouth for SupertonicMouth {
    fn rate(&self) -> u32 { RATE }
    fn speak(&mut self, text: &str, give: &mut dyn FnMut(&[f32]) -> bool) -> Result<(), String> {
        let mut is_wanted = true;
        for sentence in sentences(text) {
            // One at a time, so that being cut leaves at most one sentence to be made for nobody.
            if !is_wanted { break }
            writeln!(self.orders, "{sentence}").and_then(|()| self.orders.flush()).map_err(|error| error.to_string())?;
            loop {
                let sound = self.hear()?;
                if sound.is_empty() { break }
                is_wanted = is_wanted && give(&sound) && give(&vec![0.0; BETWEEN_SENTENCES]);
            }
        }
        Ok(())
    }
}

/* ---------- in the program apart ---------- */

/// How the voice sounds, and how long it takes with each word.
struct Style { sound: Vec<f32>, sound_sizes: [usize; 3], pace: Vec<f32>, pace_sizes: [usize; 3] }

/// The file has six sizes, then how every voice sounds, and then the pace of every one.
fn style_in(file: &[u8], voice: usize) -> Option<Style> {
    let sizes: Vec<usize> = file.get(..48)?.chunks_exact(8).map(|eight| u64::from_le_bytes(eight.try_into().unwrap_or_default()) as usize).collect();
    let (count, sound, pace) = (sizes[0], sizes[1] * sizes[2], sizes[4] * sizes[5]);
    let floats = |from: usize, many: usize| Some(file.get(48 + from * 4..48 + (from + many) * 4)?.chunks_exact(4).map(|four| f32::from_le_bytes([four[0], four[1], four[2], four[3]])).collect());
    if voice >= count { return None }
    Some(Style { sound: floats(voice * sound, sound)?, sound_sizes: [1, sizes[1], sizes[2]], pace: floats(count * sound + voice * pace, pace)?, pace_sizes: [1, sizes[4], sizes[5]] })
}

/// The noise the drawing of the sound begins from: always the same, so a sentence is always said in the same way.
struct Noise(u64);
impl Noise {
    fn share(&mut self) -> f32 {
        self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17;
        ((self.0 >> 40) as f32 + 1.0) / (1 << 24) as f32
    }
    fn next(&mut self) -> f32 { (-2.0 * self.share().ln()).sqrt() * (std::f32::consts::TAU * self.share()).cos() }
}

struct Synthesizer { duration: WindowsModel, text: WindowsModel, drawing: WindowsModel, vocoder: WindowsModel, known: Vec<i32>, style: Style, language: String }

impl Synthesizer {
    fn open(folder: &Path, voice: &str, language: &str) -> windows::core::Result<Self> {
        let model = |name: &str| WindowsModel::open(&folder.join(name));
        let voice = VOICES.iter().position(|one| *one == voice).unwrap_or(0);
        let style = style_in(&std::fs::read(folder.join("voice.bin"))?, voice).ok_or_else(|| std::io::Error::from(std::io::ErrorKind::InvalidData))?;
        let known = std::fs::read(folder.join("unicode_indexer.bin"))?.chunks_exact(4).map(|four| i32::from_le_bytes([four[0], four[1], four[2], four[3]])).collect();
        Ok(Synthesizer { duration: model("duration.onnx")?, text: model("text.onnx")?, drawing: model("drawing.onnx")?, vocoder: model("vocoder.onnx")?, known, style, language: language.into() })
    }

    fn say(&self, sentence: &str) -> windows::core::Result<Vec<f32>> {
        let letters = numbers(sentence, &self.language, &self.known);
        if letters.is_empty() { return Ok(vec![]) }
        let (count, style) = (letters.len(), &self.style);
        let every_letter = vec![1.0; count];
        let (sizes, mask_sizes) = ([1, count], [1, 1, count]);
        let (letters, letter_mask) = (|| Given::Wholes(&letters, &sizes), || Given::Floats(&every_letter, &mask_sizes));
        let sound_style = || Given::Floats(&style.sound, &style.sound_sizes);
        let seconds = self.duration.run(&[("text_ids", letters()), ("style_dp", Given::Floats(&style.pace, &style.pace_sizes)), ("text_mask", letter_mask())])?.first().copied().unwrap_or_default() / PACE;
        let meaning = self.text.run(&[("text_ids", letters()), ("style_ttl", sound_style()), ("text_mask", letter_mask())])?;

        let samples = (seconds * RATE as f32) as usize;
        let moments = samples.div_ceil(MOMENT).max(1);
        let (mut noise, every_moment) = (Noise(0x9E37_79B9_7F4A_7C15), vec![1.0; moments]);
        let mut drawing: Vec<f32> = (0..DEPTH * moments).map(|_| noise.next()).collect();
        for step in 0..STEPS {
            drawing = self.drawing.run(&[
                ("noisy_latent", Given::Floats(&drawing, &[1, DEPTH, moments])), ("text_emb", Given::Floats(&meaning, &[1, meaning.len() / count, count])), ("style_ttl", sound_style()),
                ("latent_mask", Given::Floats(&every_moment, &[1, 1, moments])), ("text_mask", letter_mask()), ("current_step", Given::Floats(&[step as f32], &[1])), ("total_step", Given::Floats(&[STEPS as f32], &[1])),
            ])?;
        }
        let mut sound = self.vocoder.run(&[("latent", Given::Floats(&drawing, &[1, DEPTH, moments]))])?;
        sound.truncate(samples);
        Ok(sound)
    }
}

fn tell(sound: &[f32]) -> std::io::Result<()> {
    let mut out = std::io::stdout().lock();
    out.write_all(&(sound.len() as u32).to_le_bytes())?;
    out.write_all(&sound.iter().flat_map(|sample| sample.to_le_bytes()).collect::<Vec<_>>())?;
    out.flush()
}

/// `args` are the folder, the voice and the language. Reads one sentence a line, and ends when the island closes its input.
pub fn run(args: &[String]) {
    let [folder, voice, language, ..] = args else { return };
    let Ok(synthesizer) = Synthesizer::open(Path::new(folder), voice, language) else { return };
    // The first sentence would take longer.
    let _ = synthesizer.say("Ok.");
    if tell(&[]).is_err() { return }
    for sentence in std::io::stdin().lock().lines().map_while(Result::ok) {
        let Ok(sound) = synthesizer.say(&sentence) else { return };
        if (!sound.is_empty() && tell(&sound).is_err()) || tell(&[]).is_err() { return }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_voice_is_read_from_its_own_place() {
        let mut file: Vec<u8> = [2_u64, 1, 2, 2, 1, 1].into_iter().flat_map(u64::to_le_bytes).collect();
        file.extend([1.0_f32, 2.0, 3.0, 4.0, 5.0, 6.0].into_iter().flat_map(f32::to_le_bytes));
        let style = style_in(&file, 1).unwrap();
        assert_eq!((style.sound, style.pace), (vec![3.0, 4.0], vec![6.0]));
        assert!(style_in(&file, 2).is_none());
        assert!(style_in(&file[..60], 1).is_none());
    }

    #[test]
    fn the_noise_is_spread_as_it_should() {
        let mut noise = Noise(7);
        let all: Vec<f32> = (0..20_000).map(|_| noise.next()).collect();
        let mean = all.iter().sum::<f32>() / all.len() as f32;
        let spread = all.iter().map(|one| (one - mean).powi(2)).sum::<f32>() / all.len() as f32;
        assert!(mean.abs() < 0.03 && (spread - 1.0).abs() < 0.05, "{mean} {spread}");
    }
}
