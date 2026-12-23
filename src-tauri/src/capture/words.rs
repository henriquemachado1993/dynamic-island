//! Reads the text in a picture with what Windows already has.

use std::path::Path;
use windows::core::{Error, Result, HSTRING};
use windows::Graphics::Imaging::BitmapDecoder;
use windows::Media::Ocr::OcrEngine;
use windows::Storage::{FileAccessMode, StorageFile};
use windows::Win32::Foundation::E_FAIL;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

pub fn words_in(path: &Path) -> Result<String> {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let picture = StorageFile::GetFileFromPathAsync(&HSTRING::from(path.as_os_str()))?.get()?.OpenAsync(FileAccessMode::Read)?.get()?;
    let decoder = BitmapDecoder::CreateAsync(&picture)?.get()?;
    let most = OcrEngine::MaxImageDimension()?;
    if decoder.PixelWidth()?.max(decoder.PixelHeight()?) > most {
        return Err(Error::new(E_FAIL, "too big to read"));
    }
    let bitmap = decoder.GetSoftwareBitmapAsync()?.get()?;
    let read = OcrEngine::TryCreateFromUserProfileLanguages()?.RecognizeAsync(&bitmap)?.get()?;
    let lines = read.Lines()?.into_iter().map(|line| line.Text().map(|text| text.to_string())).collect::<Result<Vec<_>>>()?;
    Ok(lines.join("\r\n"))
}
