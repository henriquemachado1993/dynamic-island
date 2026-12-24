//! Hears what the computer plays, or the microphone. Windows turns it into the shape that was asked for.

use windows::core::Result;
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_ALL};

const FLOATS: u16 = 3;
const ROOM: i64 = 5_000_000;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Ear { Computer, Microphone }

/// Samples a second, and how many at a time: 2 for left and right.
#[derive(Clone, Copy)]
pub struct Shape { pub rate: u32, pub channels: u16 }

pub struct Listener { ear: Ear, shape: Shape, devices: IMMDeviceEnumerator, device: String, client: IAudioClient, reader: IAudioCaptureClient }

unsafe fn default_device(devices: &IMMDeviceEnumerator, ear: Ear) -> Result<(IMMDevice, String)> {
    unsafe {
        let device = match ear {
            Ear::Computer => devices.GetDefaultAudioEndpoint(eRender, eConsole)?,
            Ear::Microphone => devices.GetDefaultAudioEndpoint(eCapture, eConsole)?,
        };
        let id = device.GetId()?;
        let name = id.to_string().unwrap_or_default();
        CoTaskMemFree(Some(id.0 as _));
        Ok((device, name))
    }
}

impl Listener {
    pub fn open(ear: Ear, shape: Shape) -> Result<Self> {
        unsafe {
            let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let (device, name) = default_device(&devices, ear)?;
            let client = device.Activate::<IAudioClient>(CLSCTX_ALL, None)?;
            let format = WAVEFORMATEX { wFormatTag: FLOATS, nChannels: shape.channels, nSamplesPerSec: shape.rate, nAvgBytesPerSec: shape.rate * shape.channels as u32 * 4, nBlockAlign: shape.channels * 4, wBitsPerSample: 32, cbSize: 0 };
            let whole = if ear == Ear::Computer { AUDCLNT_STREAMFLAGS_LOOPBACK } else { 0 };
            client.Initialize(AUDCLNT_SHAREMODE_SHARED, whole | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, ROOM, 0, &format, None)?;
            let reader = client.GetService::<IAudioCaptureClient>()?;
            client.Start()?;
            Ok(Listener { ear, shape, devices, device: name, client, reader })
        }
    }

    /// The user chose another device since it was opened.
    pub fn is_outdated(&self) -> bool {
        unsafe { default_device(&self.devices, self.ear) }.is_ok_and(|(_, now)| now != self.device)
    }

    /// Hands over each piece with the moment it was heard. Silence is left out.
    pub fn hear(&self, mut piece: impl FnMut(i64, &[f32])) -> Result<()> {
        unsafe {
            while self.reader.GetNextPacketSize()? > 0 {
                let (mut start, mut frames, mut flags, mut moment) = (std::ptr::null_mut(), 0u32, 0u32, 0u64);
                self.reader.GetBuffer(&mut start, &mut frames, &mut flags, None, Some(&mut moment))?;
                if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 == 0 && !start.is_null() {
                    piece(moment as i64, std::slice::from_raw_parts(start as *const f32, frames as usize * self.shape.channels as usize));
                }
                self.reader.ReleaseBuffer(frames)?;
            }
            Ok(())
        }
    }
}

impl Drop for Listener {
    fn drop(&mut self) {
        let _ = unsafe { self.client.Stop() };
    }
}
