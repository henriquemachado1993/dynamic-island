//! Beat levels for the equalizer. Listens to what the speakers are playing (WASAPI loopback),
//! keeps four numbers per frame and throws the samples away.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use windows::core::Result;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IAudioCaptureClient, IAudioClient, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
    AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED};

/// The capture only runs while all three allow it: something plays, the bars are on
/// screen, and the island is not hidden behind a full screen app.
pub static PLAYING: AtomicBool = AtomicBool::new(false);
pub static SHOWN: AtomicBool = AtomicBool::new(false);
pub static HIDDEN: AtomicBool = AtomicBool::new(false);
/// One wake up, one frame: 20 a second.
const TICK: Duration = Duration::from_millis(50);

/// Where one bar's frequencies end and the next one's begin, in Hz.
const CUTOFFS: [f32; 3] = [150.0, 800.0, 3500.0];
/// Loudness below this is treated as silence.
const FLOOR: f32 = 0.002;

struct Bands {
    step: [f32; 3],
    low: [[f32; 2]; 3],
    energy: [f32; 4],
    count: u32,
    peak: [f32; 4],
    level: [f32; 4],
}

impl Bands {
    fn new(rate: f32) -> Self {
        let step = CUTOFFS.map(|hz| 1.0 - (-std::f32::consts::TAU * hz / rate).exp());
        Bands { step, low: [[0.0; 2]; 3], energy: [0.0; 4], count: 0, peak: [FLOOR; 4], level: [0.0; 4] }
    }

    fn push(&mut self, x: f32) {
        for (stage, step) in self.low.iter_mut().zip(self.step) {
            stage[0] += step * (x - stage[0]);
            stage[1] += step * (stage[0] - stage[1]);
        }
        let [a, b, c] = self.low.map(|s| s[1]);
        for (energy, band) in self.energy.iter_mut().zip([a, b - a, c - b, x - c]) {
            *energy += band * band;
        }
        self.count += 1;
    }

    /// Closes a frame: each bar is this frame's loudness against its band's recent loudest.
    fn frame(&mut self) -> [f32; 4] {
        let count = self.count.max(1) as f32;
        let loudness = self.energy.map(|e| (e / count).sqrt());
        for i in 0..4 {
            self.peak[i] = loudness[i].max(self.peak[i] * 0.985).max(FLOOR);
        }
        // A band with next to nothing in it must not be stretched to full height.
        let shared = self.peak.iter().fold(0.0f32, |a, &b| a.max(b)) * 0.15;
        for i in 0..4 {
            let now = (loudness[i] / self.peak[i].max(shared)).powi(2);
            // Jump up with the hit, fall back gently.
            self.level[i] = now.max(self.level[i] * 0.6);
        }
        self.energy = [0.0; 4];
        self.count = 0;
        self.level
    }
}

struct Capture {
    client: IAudioClient,
    reader: IAudioCaptureClient,
    channels: usize,
    device: String,
    bands: Bands,
}

pub(crate) unsafe fn default_output(devices: &IMMDeviceEnumerator) -> Result<(IMMDevice, String)> {
    unsafe {
        let device = devices.GetDefaultAudioEndpoint(eRender, eConsole)?;
        let id = device.GetId()?;
        let name = id.to_string().unwrap_or_default();
        CoTaskMemFree(Some(id.0 as _));
        Ok((device, name))
    }
}

unsafe fn open(devices: &IMMDeviceEnumerator) -> Result<Capture> {
    unsafe {
        let (device, id) = default_output(devices)?;
        let client = device.Activate::<IAudioClient>(CLSCTX_ALL, None)?;
        let format = client.GetMixFormat()?;
        let (channels, rate, bits) = ((*format).nChannels, (*format).nSamplesPerSec, (*format).wBitsPerSample);
        let started = client.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, 2_000_000, 0, format, None);
        CoTaskMemFree(Some(format as _));
        started?;
        // The shared mix is 32 bit float; anything else is left alone.
        if bits != 32 || channels == 0 {
            return Err(windows::core::Error::empty());
        }
        let reader = client.GetService::<IAudioCaptureClient>()?;
        client.Start()?;
        Ok(Capture { client, reader, channels: channels as usize, device: id, bands: Bands::new(rate as f32) })
    }
}

unsafe fn drain(capture: &mut Capture) -> Result<()> {
    unsafe {
        while capture.reader.GetNextPacketSize()? > 0 {
            let (mut data, mut frames, mut flags) = (std::ptr::null_mut(), 0u32, 0u32);
            capture.reader.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
            if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 == 0 && !data.is_null() {
                let samples = std::slice::from_raw_parts(data as *const f32, frames as usize * capture.channels);
                for frame in samples.chunks_exact(capture.channels) {
                    capture.bands.push(frame.iter().sum::<f32>() / capture.channels as f32);
                }
            }
            capture.reader.ReleaseBuffer(frames)?;
        }
        Ok(())
    }
}

pub fn start(app: AppHandle) {
    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(devices) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else { return };
        let mut capture: Option<Capture> = None;
        let (mut checked, mut sent) = (Instant::now(), [0u8; 4]);
        loop {
            let wanted = PLAYING.load(Ordering::Relaxed) && SHOWN.load(Ordering::Relaxed) && !HIDDEN.load(Ordering::Relaxed);
            if !wanted {
                if let Some(old) = capture.take() {
                    let _ = old.client.Stop();
                    sent = [0; 4];
                    let _ = app.emit("levels", sent);
                }
                std::thread::sleep(Duration::from_millis(200));
                continue;
            }
            // Follow the default output when it changes.
            if capture.is_none() || checked.elapsed() > Duration::from_secs(1) {
                checked = Instant::now();
                let now = default_output(&devices).ok().map(|d| d.1);
                if capture.as_ref().map(|c| &c.device) != now.as_ref() {
                    capture = open(&devices).ok();
                }
            }
            let Some(live) = capture.as_mut() else {
                std::thread::sleep(Duration::from_millis(500));
                continue;
            };
            std::thread::sleep(TICK);
            if drain(live).is_err() {
                capture = None;
                continue;
            }
            let levels = live.bands.frame().map(|v| (v * 10.0).round() as u8 * 10);
            if levels != sent {
                sent = levels;
                let _ = app.emit("levels", levels);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loudest(hz: f32) -> usize {
        let mut bands = Bands::new(48_000.0);
        for i in 0..9600 {
            bands.push((std::f32::consts::TAU * hz * i as f32 / 48_000.0).sin() * 0.5);
        }
        (0..4).max_by(|&a, &b| bands.energy[a].total_cmp(&bands.energy[b])).unwrap()
    }

    #[test]
    fn each_range_lights_its_own_bar() {
        assert_eq!([60.0, 350.0, 1800.0, 10_000.0].map(loudest), [0, 1, 2, 3]);
    }

    #[test]
    fn bars_fall_back_after_the_sound_stops() {
        let mut bands = Bands::new(48_000.0);
        for i in 0..1600 {
            bands.push((i as f32 * 0.008).sin() * 0.5);
        }
        assert!(bands.frame()[0] > 0.9);
        for _ in 0..1600 {
            bands.push(0.0);
        }
        for _ in 0..12 {
            bands.frame();
        }
        assert!(bands.frame()[0] < 0.05);
    }

    /// Cost of the filters: `cargo test --release cost -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn cost() {
        let mut bands = Bands::new(48_000.0);
        let start = Instant::now();
        for i in 0..48_000 * 60 {
            bands.push(std::hint::black_box((i % 100) as f32 * 0.01));
        }
        std::hint::black_box(bands.frame());
        println!("one_minute_of_audio_ms={}", start.elapsed().as_millis());
    }

    /// Opens the real output for two seconds; run with `cargo test hears -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn hears_the_system() {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).unwrap();
            let mut capture = open(&devices).expect("loopback");
            let (mut top, mut lit) = ([0.0f32; 4], 0);
            for _ in 0..60 {
                std::thread::sleep(Duration::from_millis(33));
                drain(&mut capture).unwrap();
                let levels = capture.bands.frame();
                lit += levels.iter().any(|&v| v > 0.05) as u32;
                for i in 0..4 {
                    top[i] = top[i].max(levels[i]);
                }
            }
            println!("channels={} frames_with_sound={lit}/60 highest={top:?}", capture.channels);
        }
    }
}
