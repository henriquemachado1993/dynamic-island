//! The program that hears, apart from the island: this same executable, started with a mark. The models stay in its
//! memory only while it runs, and if they break the island goes on. It says what happens in lines of JSON, obeys
//! "hold", "over", "go on", "asked", "answered" and "deaf for", and ends when the island closes its input, or when nobody speaks for some minutes.

use super::engine::{Engine, PIECE, RATE};
use super::pace::Pace;
use super::parts::TONE;
use super::sentence_end::SentenceEnd;
use super::utterance::{Heard, Utterance};
use crate::capture::listener::{Ear, Listener, Shape};
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

pub const EARS_FLAG: &str = "--rick-ears";
pub const HOLD: &str = "hold";
pub const OVER: &str = "over";
pub const GO_ON: &str = "go on";
pub const ASKED: &str = "asked";
pub const ANSWERED: &str = "answered";
/// Followed by how many ms: one of his own sounds is playing.
pub const DEAF_FOR: &str = "deaf for ";
const READS_EVERY: Duration = Duration::from_millis(30);
const LOOKS_FOR_ANOTHER_EVERY: Duration = Duration::from_secs(2);
/// The last seconds are shown, so that the microphone never closes by surprise.
const WARNS_BEFORE: Duration = Duration::from_secs(10);

/// Set while Rick thinks aloud, so he does not hear himself.
static IS_HELD: AtomicBool = AtomicBool::new(false);
/// Set while he speaks and may be interrupted.
static IS_OVER_HIM: AtomicBool = AtomicBool::new(false);
/// Set while a question of his waits for the user, who may answer aloud.
static IS_ASKED: AtomicBool = AtomicBool::new(false);
/// Apart from `IS_HELD`, or the end of a sound would let him hear his own voice that began meanwhile.
static DEAF_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);
fn is_deaf() -> bool { DEAF_UNTIL.lock().unwrap().is_some_and(|until| Instant::now() < until) }
fn deaf_time(order: &str) -> Option<Duration> { order.strip_prefix(DEAF_FOR)?.parse().ok().map(Duration::from_millis) }

fn tell(line: Value) {
    let mut out = std::io::stdout().lock();
    // Nobody reads any more: the island is gone.
    if writeln!(out, "{line}").and_then(|()| out.flush()).is_err() { std::process::exit(0) }
}

fn obey() {
    for line in std::io::stdin().lock().lines().map_while(Result::ok) {
        if let Some(time) = deaf_time(line.trim()) { *DEAF_UNTIL.lock().unwrap() = Some(Instant::now() + time); continue }
        let (is_held, is_over_him) = match line.trim() { HOLD => (true, false), OVER => (false, true), GO_ON => (false, false), other => { if [ASKED, ANSWERED].contains(&other) { IS_ASKED.store(other == ASKED, Ordering::Relaxed) } continue } };
        IS_HELD.store(is_held, Ordering::Relaxed);
        IS_OVER_HIM.store(is_over_him, Ordering::Relaxed);
    }
    std::process::exit(0);
}

/// In a thread of its own, so nothing is lost while a sentence is written down.
fn use_microphone(give: Sender<Vec<f32>>) {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let mut open: Option<Listener> = None;
    let mut looked = Instant::now();
    loop {
        if open.is_none() || looked.elapsed() > LOOKS_FOR_ANOTHER_EVERY {
            looked = Instant::now();
            if open.as_ref().is_none_or(Listener::is_outdated) {
                drop(open.take());
                open = Listener::open(Ear::Microphone, Shape { rate: RATE, channels: 1 }).ok();
                if open.is_none() { tell(json!({ "kind": "no_microphone" })); std::thread::sleep(LOOKS_FOR_ANOTHER_EVERY) }
            }
        }
        let mut is_wanted = true;
        let read = open.as_ref().map(|listener| listener.hear(|_, sound| is_wanted &= give.send(sound.into()).is_ok()));
        if !is_wanted { return }
        if matches!(read, Some(Err(_))) { open = None }
        std::thread::sleep(READS_EVERY);
    }
}
/// A recording in place of the microphone, at the pace it was spoken: raw samples of 32 bits.
#[cfg(debug_assertions)]
fn use_recording(path: &Path, give: &Sender<Vec<f32>>) {
    let samples: Vec<f32> = std::fs::read(path).unwrap_or_default().chunks_exact(4).map(|bytes| f32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])).collect();
    let started = Instant::now();
    for (at, piece) in samples.chunks(PIECE).enumerate() {
        let due = Duration::from_secs_f64((at * PIECE) as f64 / RATE as f64);
        std::thread::sleep(due.saturating_sub(started.elapsed()));
        if give.send(piece.into()).is_err() { return }
    }
    loop { std::thread::sleep(READS_EVERY); if give.send(vec![0.0; PIECE]).is_err() { return } }
}
fn sounds() -> Receiver<Vec<f32>> {
    let (give, take) = channel();
    std::thread::spawn(move || {
        #[cfg(debug_assertions)]
        if let Some(recording) = std::env::var_os("ISLAND_TEST_VOICE") { return use_recording(Path::new(&recording), &give) }
        use_microphone(give)
    });
    take
}

/// How loud the voice is, from 0 to 1, for the page to move with it. Said about ten times a second, only while someone speaks.
const TELLS_LOUDNESS_EVERY: usize = 3;
/// An ordinary voice close to a microphone reaches the top.
const LOUD_VOICE: f32 = 0.12;
fn loudness(piece: &[f32]) -> f32 {
    let strength = (piece.iter().map(|sample| sample * sample).sum::<f32>() / piece.len().max(1) as f32).sqrt();
    (strength / LOUD_VOICE).clamp(0.0, 1.0)
}

struct Patience { limit: Duration, since: Instant, is_warning: bool }
impl Patience {
    fn start_over(&mut self) {
        self.since = Instant::now();
        if std::mem::take(&mut self.is_warning) { tell(json!({ "kind": "stays" })) }
    }
    /// Whether nobody spoke for too long.
    fn has_ended(&mut self) -> bool {
        let quiet = self.since.elapsed();
        if quiet + WARNS_BEFORE >= self.limit && !self.is_warning {
            self.is_warning = true;
            tell(json!({ "kind": "closing", "seconds": self.limit.saturating_sub(quiet).as_secs() }));
        }
        quiet >= self.limit
    }
}

fn listen(mut engine: Engine, tone: Option<SentenceEnd>, pace: Pace, limit: Duration) {
    let (sounds, mut left, mut utterance, mut spoken) = (sounds(), Vec::new(), Utterance::default(), 0);
    // Written down while the pause goes on, and thrown away if the voice comes back.
    let (mut draft, mut last_voice) = (None::<String>, Instant::now());
    let mut patience = Patience { limit, since: Instant::now(), is_warning: false };
    loop {
        match sounds.recv_timeout(Duration::from_millis(500)) { Ok(sound) => left.extend(sound), Err(RecvTimeoutError::Timeout) => {} Err(RecvTimeoutError::Disconnected) => return }
        if IS_HELD.load(Ordering::Relaxed) || is_deaf() {
            if utterance.is_going() { tell(json!({ "kind": "noise" })) }
            left.clear(); utterance = Utterance::default(); draft = None; engine.forget_what_was_heard(); patience.start_over();
            continue;
        }
        let is_over_him = IS_OVER_HIM.load(Ordering::Relaxed);
        // The silence of who is listening to him, or reading what he asks, is not leaving.
        if is_over_him || IS_ASKED.load(Ordering::Relaxed) { patience.start_over() }
        let whole = left.len() / PIECE * PIECE;
        for piece in left.drain(..whole).collect::<Vec<_>>().chunks_exact(PIECE) {
            let chance = engine.chance_of_speech(piece);
            utterance.over_him(is_over_him);
            let heard = utterance.take(piece, chance);
            if utterance.is_speaking() { draft = None; last_voice = Instant::now() }
            match heard {
                Heard::Nothing => {}
                Heard::Started => tell(json!({ "kind": "speaking" })),
                Heard::WasNoise => tell(json!({ "kind": "noise" })),
                Heard::Paused => {
                    draft = engine.write_down(utterance.so_far());
                    let has_ended = tone.as_ref().and_then(|tone| tone.has_come(utterance.tone()).ok());
                    utterance.ends_after(pace.pause_after(draft.as_deref().unwrap_or_default(), has_ended));
                }
                Heard::Said(sound) => {
                    let text = draft.take().or_else(|| { tell(json!({ "kind": "writing" })); engine.write_down(&sound) }).unwrap_or_default();
                    tell(json!({ "kind": "said", "text": text, "waited": last_voice.elapsed().as_millis() as u64 }));
                }
            }
            if utterance.is_going() {
                patience.start_over();
                spoken += 1;
                if spoken % TELLS_LOUDNESS_EVERY == 0 { tell(json!({ "kind": "loudness", "loud": loudness(piece) })) }
            }
        }
        if patience.has_ended() { return }
    }
}

/// Hearing three seconds of nothing wakes the model up, and says how fast this computer is.
fn warm_up(engine: &mut Engine) -> u64 {
    let started = Instant::now();
    engine.write_down(&vec![0.0; RATE as usize * 3]);
    started.elapsed().as_millis() as u64
}

/// An older Windows does not open this model, and without it every pause is judged by its words alone.
fn open_tone(folder: &Path) -> Option<SentenceEnd> {
    let tone = SentenceEnd::open(&folder.join(TONE)).ok()?;
    // The first time takes longer.
    tone.has_come(&[]).ok().map(|_| tone)
}

/// `args` are the folder of the models, how many seconds of silence end it, and the pace of the talk.
pub fn run(args: &[String]) {
    std::thread::spawn(obey);
    let (Some(folder), Some(limit)) = (args.first(), args.get(1).and_then(|seconds| seconds.parse().ok())) else { return };
    match Engine::open(Path::new(folder)) {
        Ok(mut engine) => {
            // The first one also reads the model from the disk.
            warm_up(&mut engine);
            tell(json!({ "kind": "ready", "took": warm_up(&mut engine) }));
            if limit > 0 { listen(engine, open_tone(Path::new(folder)), Pace::named(args.get(2).map_or("", String::as_str)), Duration::from_secs(limit)) }
        }
        Err(why) => tell(json!({ "kind": "broken", "why": why })),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loudness_goes_from_silence_to_a_loud_voice() {
        assert_eq!(loudness(&[0.0; PIECE]), 0.0);
        assert!((0.3..0.7).contains(&loudness(&[0.06; PIECE])));
        assert_eq!(loudness(&[-0.9; PIECE]), 1.0);
        assert_eq!(loudness(&[]), 0.0);
    }

    #[test]
    fn it_is_deaf_only_for_the_time_it_was_told() {
        assert_eq!(deaf_time("deaf for 450"), Some(Duration::from_millis(450)));
        assert_eq!((deaf_time("hold"), deaf_time("deaf for ever")), (None, None));
    }

    /// Only counts what comes, and keeps nothing: `cargo test the_real_microphone -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn the_real_microphone_gives_16000_samples_a_second() {
        let (give, take) = channel();
        std::thread::spawn(move || use_microphone(give));
        let first = take.recv_timeout(Duration::from_secs(3)).unwrap().len();
        let (started, mut count) = (Instant::now(), first);
        while started.elapsed() < Duration::from_secs(2) { count += take.recv_timeout(Duration::from_secs(1)).map_or(0, |sound| sound.len()) }
        println!("{count} samples in 2 s");
        assert!((28_000..40_000).contains(&count));
    }
}
