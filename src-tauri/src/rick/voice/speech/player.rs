//! The way out to the speakers for a sound that is still being made. Windows does not take it for a song, as it would
//! with a media player.

use std::time::{Duration, Instant};
use windows::core::{Error, Result, HRESULT};
use windows::Win32::Media::Audio::{waveOutClose, waveOutOpen, waveOutPause, waveOutPrepareHeader, waveOutReset, waveOutRestart, waveOutUnprepareHeader, waveOutWrite, CALLBACK_NULL, HWAVEOUT, WAVEFORMATEX, WAVEHDR, WAVE_FORMAT_PCM, WAVE_MAPPER, WHDR_DONE};

/// Held back at the start, so a small delay in the next piece is not heard.
const HELD_BACK: f32 = 0.1;
const HEADER: u32 = size_of::<WAVEHDR>() as u32;

struct Piece { header: WAVEHDR, _samples: Vec<i16> }
pub struct Player { device: HWAVEOUT, pieces: Vec<Box<Piece>>, rate: u32, held: usize, opened: Instant, began: Option<Duration>, is_held: bool }

fn check(code: u32) -> Result<()> {
    if code == 0 { Ok(()) } else { Err(Error::new(HRESULT(0x8007_0000_u32 as i32), format!("the sound device answered {code}"))) }
}

impl Player {
    pub fn open(rate: u32) -> Result<Self> {
        let form = WAVEFORMATEX { wFormatTag: WAVE_FORMAT_PCM as u16, nChannels: 1, nSamplesPerSec: rate, nAvgBytesPerSec: rate * 2, nBlockAlign: 2, wBitsPerSample: 16, cbSize: 0 };
        let mut device = HWAVEOUT::default();
        unsafe {
            check(waveOutOpen(Some(&mut device), WAVE_MAPPER, &form, None, None, CALLBACK_NULL))?;
            check(waveOutPause(device))?;
        }
        Ok(Player { device, pieces: vec![], rate, held: 0, opened: Instant::now(), began: None, is_held: false })
    }

    fn begin(&mut self) -> Result<()> {
        if self.began.is_some() { return Ok(()) }
        if !self.is_held { unsafe { check(waveOutRestart(self.device))? } }
        self.began = Some(self.opened.elapsed());
        Ok(())
    }
    /// Held, the sound waits where it is.
    pub fn hold(&mut self, is_held: bool) -> Result<()> {
        if std::mem::replace(&mut self.is_held, is_held) == is_held || self.began.is_none() { return Ok(()) }
        unsafe { check(if is_held { waveOutPause(self.device) } else { waveOutRestart(self.device) }) }
    }

    pub fn add(&mut self, sound: &[f32]) -> Result<()> {
        if sound.is_empty() { return Ok(()) }
        let mut samples: Vec<i16> = sound.iter().map(|sample| (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16).collect();
        let header = WAVEHDR { lpData: windows::core::PSTR(samples.as_mut_ptr().cast()), dwBufferLength: samples.len() as u32 * 2, ..Default::default() };
        // Windows keeps the address of the header until the piece was heard, so it stays in its box.
        let mut piece = Box::new(Piece { header, _samples: samples });
        unsafe {
            check(waveOutPrepareHeader(self.device, &mut piece.header, HEADER))?;
            check(waveOutWrite(self.device, &mut piece.header, HEADER))?;
        }
        self.pieces.push(piece);
        self.held += sound.len();
        if self.held as f32 >= self.rate as f32 * HELD_BACK { self.begin()? }
        Ok(())
    }

    /// Everything was given: a short sentence may not have begun yet.
    pub fn end(&mut self) -> Result<()> { self.begin() }
    pub fn is_silent(&self) -> bool { self.pieces.iter().all(|piece| unsafe { std::ptr::read_volatile(&raw const piece.header.dwFlags) } & WHDR_DONE != 0) }
    /// How long the first sound took, or nothing if none came.
    pub fn began(&self) -> Option<Duration> { self.began.filter(|_| !self.pieces.is_empty()) }
}
impl Drop for Player {
    fn drop(&mut self) {
        unsafe {
            waveOutReset(self.device);
            for piece in &mut self.pieces { waveOutUnprepareHeader(self.device, &mut piece.header, HEADER); }
            waveOutClose(self.device);
        }
    }
}
