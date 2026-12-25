//! Videos already recorded: closing one properly, cutting it and turning it into a GIF.

use super::encoder::{start_media, SECOND};
use std::path::Path;
use windows::core::{Error, Result, GUID, HSTRING};
use windows::Win32::Foundation::E_FAIL;
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::StructuredStorage::{PropVariantToInt64, PROPVARIANT};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

const ALL: u32 = MF_SOURCE_READER_ALL_STREAMS.0 as u32;
const ANY: u32 = MF_SOURCE_READER_ANY_STREAM.0 as u32;
const PICTURE: u32 = MF_SOURCE_READER_FIRST_VIDEO_STREAM.0 as u32;

fn open(path: &Path, wanted: Option<&IMFAttributes>) -> Result<IMFSourceReader> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        start_media()?;
        MFCreateSourceReaderFromURL(&HSTRING::from(path.as_os_str()), wanted)
    }
}

/// Whether there is something to save in it. One that was cut before its beginning was written does not even open.
pub fn is_readable(path: &Path) -> bool {
    open(path, None).is_ok_and(|reader| unsafe { reader.GetNativeMediaType(0, 0) }.is_ok())
}

fn attributes(kind: Option<(&GUID, &GUID)>, flag: Option<&GUID>) -> Result<IMFAttributes> {
    unsafe {
        let mut made = None;
        MFCreateAttributes(&mut made, 2)?;
        let made = made.unwrap();
        if let Some((key, value)) = kind {
            made.SetGUID(key, value)?;
        }
        if let Some(flag) = flag {
            made.SetUINT32(flag, 1)?;
        }
        Ok(made)
    }
}

fn length(reader: &IMFSourceReader) -> i64 {
    unsafe { reader.GetPresentationAttribute(MF_SOURCE_READER_MEDIASOURCE.0 as u32, &MF_PD_DURATION).and_then(|length| PropVariantToInt64(&length)).unwrap_or(0) }
}

fn go_to(reader: &IMFSourceReader, time: i64) -> Result<()> {
    unsafe { reader.SetCurrentPosition(&GUID::zeroed(), &PROPVARIANT::from(time)) }
}

/// Copies from `start` until `end` without compressing again, so it is quick and nothing is lost. It begins at the
/// whole picture before `start`, at most a second earlier. Returns how long the new one is.
pub fn copy_part(from: &Path, to: &Path, start: i64, end: Option<i64>) -> Result<i64> {
    unsafe {
        let reader = open(from, None)?;
        let writer = MFCreateSinkWriterFromURL(&HSTRING::from(to.as_os_str()), None, &attributes(Some((&MF_TRANSCODE_CONTAINERTYPE, &MFTranscodeContainerType_MPEG4)), None)?)?;
        reader.SetStreamSelection(ALL, true)?;
        let (mut streams, mut video) = (vec![], 0);
        while let Ok(kind) = reader.GetNativeMediaType(streams.len() as u32, 0) {
            if kind.GetGUID(&MF_MT_MAJOR_TYPE)? == MFMediaType_Video {
                video = streams.len();
            }
            let stream = writer.AddStream(&kind)?;
            writer.SetInputMediaType(stream, &kind, None)?;
            streams.push(stream);
        }
        if streams.is_empty() {
            return Err(Error::new(E_FAIL, "nothing in the video"));
        }
        writer.BeginWriting()?;
        if start > 0 {
            go_to(&reader, start)?;
        }
        // The sound that comes before the first picture waits for it, to know where the new beginning is.
        let (mut first, mut early, mut over, mut last) = (None, vec![], vec![false; streams.len()], 0);
        let write = |stream: usize, sample: &IMFSample, first: i64| -> Result<()> {
            sample.SetSampleTime(sample.GetSampleTime()? - first)?;
            if let Ok(decoded) = sample.GetUINT64(&MFSampleExtension_DecodeTimestamp) {
                sample.SetUINT64(&MFSampleExtension_DecodeTimestamp, (decoded as i64 - first) as u64)?;
            }
            writer.WriteSample(streams[stream], sample)
        };
        while over.contains(&false) {
            let (mut stream, mut flags, mut time, mut sample) = (0, 0, 0, None);
            reader.ReadSample(ANY, 0, Some(&mut stream), Some(&mut flags), Some(&mut time), Some(&mut sample))?;
            let stream = stream as usize;
            if flags & MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 || end.is_some_and(|end| time >= end) {
                if !over[stream] {
                    over[stream] = true;
                    let _ = reader.SetStreamSelection(stream as u32, false);
                }
                continue;
            }
            let Some(sample) = sample else { continue };
            if stream == video && first.is_none() {
                first = Some(time);
                for (stream, sample) in early.drain(..) {
                    let sample: IMFSample = sample;
                    if sample.GetSampleTime()? >= time {
                        write(stream, &sample, time)?;
                    }
                }
            }
            match first {
                None => early.push((stream, sample)),
                Some(first) if time >= first => {
                    last = last.max(time - first + sample.GetSampleDuration().unwrap_or(0));
                    write(stream, &sample, first)?;
                }
                _ => {}
            }
        }
        writer.Finalize()?;
        Ok(last)
    }
}

/// A GIF has no sound and grows fast, so it is smaller and slower than the video.
const GIF_WIDEST: usize = 1000;
const GIF_EVERY: i64 = SECOND / 10;
pub const GIF_LONGEST: i64 = 60 * SECOND;

/// `top` is the first row and `pitch` how far the next one is: rows may be padded, or go from the bottom up.
unsafe fn unpad(top: *const u8, pitch: i32, w: usize, h: usize) -> Vec<u8> {
    let row = |y: usize| unsafe { std::slice::from_raw_parts(top.offset(y as isize * pitch as isize), w * 4) };
    (0..h).flat_map(|y| row(y).chunks_exact(4).flat_map(|p| [p[2], p[1], p[0], 255])).collect()
}

/// The part of each picture that is meant to be seen: videos are kept in blocks of 16, and the rest is filling.
fn seen_size(kind: &IMFMediaType) -> Result<(usize, usize)> {
    unsafe {
        let mut area = MFVideoArea::default();
        let place = std::slice::from_raw_parts_mut(&mut area as *mut _ as *mut u8, std::mem::size_of::<MFVideoArea>());
        if kind.GetBlob(&MF_MT_MINIMUM_DISPLAY_APERTURE, place, None).is_ok() && area.Area.cx > 0 && area.Area.cy > 0 {
            return Ok((area.Area.cx as usize, area.Area.cy as usize));
        }
        let size = kind.GetUINT64(&MF_MT_FRAME_SIZE)?;
        Ok(((size >> 32) as usize, size as u32 as usize))
    }
}

/// Reads the pictures of a video, one after the other.
struct Pictures { reader: IMFSourceReader }

type Trouble = Box<dyn std::error::Error>;
type Pixels = (Vec<u8>, usize, usize);

impl Pictures {
    fn open(path: &Path) -> Result<Self> {
        unsafe {
            let reader = open(path, Some(&attributes(None, Some(&MF_SOURCE_READER_ENABLE_VIDEO_PROCESSING))?))?;
            reader.SetStreamSelection(ALL, false)?;
            reader.SetStreamSelection(PICTURE, true)?;
            let kind = MFCreateMediaType()?;
            kind.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
            kind.SetGUID(&MF_MT_SUBTYPE, &MFVideoFormat_RGB32)?;
            reader.SetCurrentMediaType(PICTURE, None, &kind)?;
            Ok(Pictures { reader })
        }
    }

    /// The next one that is `wanted`, made smaller. None at the end.
    fn next(&self, widest: usize, wanted: impl Fn(i64) -> bool) -> std::result::Result<Option<(i64, Pixels)>, Trouble> {
        loop {
            let (mut flags, mut time, mut sample) = (0, 0, None);
            unsafe { self.reader.ReadSample(PICTURE, 0, None, Some(&mut flags), Some(&mut time), Some(&mut sample))? };
            if flags & MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 {
                return Ok(None);
            }
            if let Some(sample) = sample.filter(|_| wanted(time)) {
                return Ok(Some((time, self.small(&sample, widest)?)));
            }
        }
    }

    fn small(&self, sample: &IMFSample, widest: usize) -> std::result::Result<Pixels, Trouble> {
        unsafe {
            // Asked each time: the real size is only known after the first picture was read.
            let kind = self.reader.GetCurrentMediaType(PICTURE)?;
            let (w, h) = seen_size(&kind)?;
            let whole = kind.GetUINT64(&MF_MT_FRAME_SIZE)?;
            let pitch = kind.GetUINT32(&MF_MT_DEFAULT_STRIDE).map_or((whole >> 32) as i32 * 4, |pitch| pitch as i32);
            let (step, rows) = (pitch.unsigned_abs() as usize, whole as u32 as usize);
            let buffer = sample.ConvertToContiguousBuffer()?;
            let (mut start, mut size) = (std::ptr::null_mut(), 0);
            buffer.Lock(&mut start, None, Some(&mut size))?;
            let is_whole = size as usize >= step * rows && w * 4 <= step && h <= rows;
            let top = if pitch < 0 { start.add(step * (rows - 1)) } else { start };
            let rgba = is_whole.then(|| unpad(top, pitch, w, h));
            buffer.Unlock()?;
            Ok(crate::clips::shrink(&rgba.ok_or("short picture")?, w, h, widest))
        }
    }
}

pub fn make_gif(from: &Path, to: &Path) -> std::result::Result<(), Trouble> {
    let pictures = Pictures::open(from)?;
    if length(&pictures.reader) > GIF_LONGEST + SECOND {
        return Err("too long for a GIF".into());
    }
    let (mut out, mut next) = (None, 0);
    while let Some((time, (mut rgba, w, h))) = pictures.next(GIF_WIDEST, |time| time >= next)? {
        next = time - time % GIF_EVERY + GIF_EVERY;
        if out.is_none() {
            let mut made = gif::Encoder::new(std::io::BufWriter::new(std::fs::File::create(to)?), w as u16, h as u16, &[])?;
            made.set_repeat(gif::Repeat::Infinite)?;
            out = Some(made);
        }
        let mut picture = gif::Frame::from_rgba_speed(w as u16, h as u16, &mut rgba, 20);
        picture.delay = (GIF_EVERY / (SECOND / 100)) as u16;
        out.as_mut().unwrap().write_frame(&picture)?;
    }
    out.map(|_| ()).ok_or_else(|| "no picture in the video".into())
}

/// Some pictures along the video, to know where to cut.
pub fn strip(path: &Path, count: i64, widest: usize) -> std::result::Result<Vec<Pixels>, Trouble> {
    let pictures = Pictures::open(path)?;
    let whole = length(&pictures.reader);
    let mut found = vec![];
    for i in 0..count {
        go_to(&pictures.reader, whole * i / count)?;
        if let Some((_, picture)) = pictures.next(widest, |_| true)? {
            found.push(picture);
        }
    }
    Ok(found)
}

/// The highest sample of each second, to check that something was heard.
#[cfg(test)]
pub fn loudest(path: &Path) -> Result<String> {
    unsafe {
        let reader = open(path, None)?;
        let sound = MF_SOURCE_READER_FIRST_AUDIO_STREAM.0 as u32;
        reader.SetStreamSelection(ALL, false)?;
        reader.SetStreamSelection(sound, true)?;
        let kind = MFCreateMediaType()?;
        kind.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
        kind.SetGUID(&MF_MT_SUBTYPE, &MFAudioFormat_PCM)?;
        reader.SetCurrentMediaType(sound, None, &kind)?;
        let mut peaks = vec![];
        loop {
            let (mut flags, mut time, mut sample) = (0, 0, None);
            reader.ReadSample(sound, 0, None, Some(&mut flags), Some(&mut time), Some(&mut sample))?;
            let Some(sample) = sample else { break };
            let buffer = sample.ConvertToContiguousBuffer()?;
            let (mut start, mut size) = (std::ptr::null_mut(), 0);
            buffer.Lock(&mut start, None, Some(&mut size))?;
            let peak = std::slice::from_raw_parts(start as *const i16, size as usize / 2).iter().map(|s| s.unsigned_abs()).max().unwrap_or(0);
            buffer.Unlock()?;
            peaks.resize(peaks.len().max((time / SECOND) as usize + 1), 0);
            let second = &mut peaks[(time / SECOND) as usize];
            *second = peak.max(*second);
        }
        Ok(format!("{peaks:?}"))
    }
}

#[cfg(test)]
mod tests {
    use super::unpad;

    #[test]
    fn padded_and_upside_down_rows_are_put_right() {
        let bytes = [1, 2, 3, 0, 9, 9, 9, 9, 4, 5, 6, 0, 9, 9, 9, 9];
        assert_eq!(unsafe { unpad(bytes.as_ptr(), 8, 1, 2) }, [3, 2, 1, 255, 6, 5, 4, 255]);
        assert_eq!(unsafe { unpad(bytes.as_ptr().add(8), -8, 1, 2) }, [6, 5, 4, 255, 3, 2, 1, 255]);
    }
}
