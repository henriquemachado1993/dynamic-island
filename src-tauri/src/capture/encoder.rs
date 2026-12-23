//! Compresses pictures and sound into an MP4, with the graphics card when it can.

use super::convert::Converter;
use super::graphics::Graphics;
use std::path::Path;
use windows::core::{Interface, Result, HSTRING};
use windows::Win32::Graphics::Direct3D11::{ID3D11Texture2D, D3D11_BIND_RENDER_TARGET, D3D11_BIND_VIDEO_ENCODER};
use windows::Win32::Media::MediaFoundation::*;

pub const SOUND_RATE: u32 = 48_000;
/// Windows counts time in tenths of a microsecond.
pub const SECOND: i64 = 10_000_000;
const SOUND_BYTES_A_SECOND: u32 = 20_000;

pub struct Encoder {
    writer: IMFSinkWriter,
    ready: IMFVideoSampleAllocatorEx,
    converter: Converter,
    video: u32,
    sound: u32,
}

/// Both sides of a pair in one number, as Media Foundation keeps sizes and rates.
fn pair(a: u32, b: u32) -> u64 {
    (a as u64) << 32 | b as u64
}

/// Text and lines need more than a film does, but a still screen spends far less than this.
fn bits_a_second((w, h): (u32, u32), fps: u32) -> u32 {
    ((w as u64 * h as u64 * fps as u64) / 9).clamp(1_500_000, 40_000_000) as u32
}

fn video_type(kind: &windows::core::GUID, size: (u32, u32), fps: u32) -> Result<IMFMediaType> {
    unsafe {
        let kept = MFCreateMediaType()?;
        kept.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
        kept.SetGUID(&MF_MT_SUBTYPE, kind)?;
        kept.SetUINT64(&MF_MT_FRAME_SIZE, pair(size.0, size.1))?;
        kept.SetUINT64(&MF_MT_FRAME_RATE, pair(fps, 1))?;
        kept.SetUINT64(&MF_MT_PIXEL_ASPECT_RATIO, pair(1, 1))?;
        kept.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
        kept.SetUINT32(&MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32)?;
        kept.SetUINT32(&MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32)?;
        kept.SetUINT32(&MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709.0 as u32)?;
        kept.SetUINT32(&MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235.0 as u32)?;
        Ok(kept)
    }
}

fn sound_type(kind: &windows::core::GUID) -> Result<IMFMediaType> {
    unsafe {
        let kept = MFCreateMediaType()?;
        kept.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
        kept.SetGUID(&MF_MT_SUBTYPE, kind)?;
        kept.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, SOUND_RATE)?;
        kept.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, 2)?;
        kept.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
        Ok(kept)
    }
}

pub fn start_media() -> Result<()> {
    unsafe { MFStartup(MF_VERSION, MFSTARTUP_FULL) }
}

impl Encoder {
    /// The file is written in pieces, so what was recorded can be saved even if the computer turns off.
    pub fn create(graphics: &Graphics, path: &Path, from: (u32, u32), size: (u32, u32), fps: u32) -> Result<Self> {
        unsafe {
            let (mut token, mut manager) = (0, None);
            MFCreateDXGIDeviceManager(&mut token, &mut manager)?;
            let manager = manager.unwrap();
            manager.ResetDevice(&graphics.device, token)?;

            let mut wanted = None;
            MFCreateAttributes(&mut wanted, 4)?;
            let wanted = wanted.unwrap();
            wanted.SetUINT32(&MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS, 1)?;
            wanted.SetUINT32(&MF_SINK_WRITER_DISABLE_THROTTLING, 1)?;
            wanted.SetGUID(&MF_TRANSCODE_CONTAINERTYPE, &MFTranscodeContainerType_FMPEG4)?;
            wanted.SetUnknown(&MF_SINK_WRITER_D3D_MANAGER, &manager)?;
            let writer = MFCreateSinkWriterFromURL(&HSTRING::from(path.as_os_str()), None, &wanted)?;

            let packed = video_type(&MFVideoFormat_H264, size, fps)?;
            packed.SetUINT32(&MF_MT_AVG_BITRATE, bits_a_second(size, fps))?;
            packed.SetUINT32(&MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_High.0 as u32)?;
            // A whole picture each second, so the video can be cut close to anywhere.
            packed.SetUINT32(&MF_MT_MAX_KEYFRAME_SPACING, fps)?;
            let video = writer.AddStream(&packed)?;
            let raw = video_type(&MFVideoFormat_NV12, size, fps)?;
            writer.SetInputMediaType(video, &raw, &how_to_spend(bits_a_second(size, fps))?)?;

            let packed = sound_type(&MFAudioFormat_AAC)?;
            packed.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, SOUND_BYTES_A_SECOND)?;
            let sound = writer.AddStream(&packed)?;
            let plain = sound_type(&MFAudioFormat_PCM)?;
            plain.SetUINT32(&MF_MT_AUDIO_BLOCK_ALIGNMENT, 4)?;
            plain.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, SOUND_RATE * 4)?;
            writer.SetInputMediaType(sound, &plain, None)?;
            writer.BeginWriting()?;

            // It hands out pictures the encoder has already finished with.
            let mut made = std::ptr::null_mut();
            MFCreateVideoSampleAllocatorEx(&IMFVideoSampleAllocatorEx::IID, &mut made)?;
            let ready = IMFVideoSampleAllocatorEx::from_raw(made);
            ready.SetDirectXManager(&manager)?;
            let mut looks = None;
            MFCreateAttributes(&mut looks, 1)?;
            let looks = looks.unwrap();
            looks.SetUINT32(&MF_SA_D3D11_BINDFLAGS, (D3D11_BIND_RENDER_TARGET.0 | D3D11_BIND_VIDEO_ENCODER.0) as u32)?;
            ready.InitializeSampleAllocatorEx(4, 24, &looks, &raw)?;
            Ok(Encoder { writer, ready, converter: Converter::new(graphics, from, size)?, video, sound })
        }
    }

    /// When the encoder is behind, this picture is left out: the one before stays a little longer.
    pub fn picture(&self, picture: &ID3D11Texture2D, at: i64, lasts: i64) -> Result<()> {
        unsafe {
            let Ok(sample) = self.ready.AllocateSample() else { return Ok(()) };
            let place = sample.GetBufferByIndex(0)?.cast::<IMFDXGIBuffer>()?;
            let mut texture = std::ptr::null_mut();
            place.GetResource(&ID3D11Texture2D::IID, &mut texture)?;
            self.converter.convert(picture, &ID3D11Texture2D::from_raw(texture), place.GetSubresourceIndex()?)?;
            let buffer = sample.GetBufferByIndex(0)?;
            buffer.SetCurrentLength(buffer.GetMaxLength()?)?;
            sample.SetSampleTime(at)?;
            sample.SetSampleDuration(lasts)?;
            self.writer.WriteSample(self.video, &sample)
        }
    }

    /// `first` is the place of these samples since the beginning, each one with left and right.
    pub fn sound(&self, samples: &[i16], first: u64) -> Result<()> {
        if samples.is_empty() {
            return Ok(());
        }
        let time = |frames: u64| (frames * SECOND as u64 / SOUND_RATE as u64) as i64;
        unsafe {
            let bytes = std::mem::size_of_val(samples) as u32;
            let buffer = MFCreateMemoryBuffer(bytes)?;
            let mut start = std::ptr::null_mut();
            buffer.Lock(&mut start, None, None)?;
            std::ptr::copy_nonoverlapping(samples.as_ptr() as *const u8, start, bytes as usize);
            buffer.Unlock()?;
            buffer.SetCurrentLength(bytes)?;
            let sample = MFCreateSample()?;
            sample.AddBuffer(&buffer)?;
            sample.SetSampleTime(time(first))?;
            sample.SetSampleDuration(time(samples.len() as u64 / 2))?;
            self.writer.WriteSample(self.sound, &sample)
        }
    }

    pub fn finish(self) -> Result<()> {
        unsafe { self.writer.Finalize() }
    }
}

/// By quality and not by size: a screen where nothing moves takes almost no room.
fn how_to_spend(most: u32) -> Result<IMFAttributes> {
    unsafe {
        let mut chosen = None;
        MFCreateAttributes(&mut chosen, 5)?;
        let chosen = chosen.unwrap();
        chosen.SetUINT32(&CODECAPI_AVEncCommonRateControlMode, eAVEncCommonRateControlMode_PeakConstrainedVBR.0 as u32)?;
        chosen.SetUINT32(&CODECAPI_AVEncCommonMeanBitRate, most / 2)?;
        chosen.SetUINT32(&CODECAPI_AVEncCommonMaxBitRate, most * 2)?;
        chosen.SetUINT32(&CODECAPI_AVEncMPVDefaultBPictureCount, 0)?;
        Ok(chosen)
    }
}
