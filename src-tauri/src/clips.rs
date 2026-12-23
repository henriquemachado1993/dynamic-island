//! Copied images. They live in memory; only the ones the user pins are written to disk.

use arboard::{Clipboard, ImageData};
use base64::Engine;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

/// Newest first: id and PNG.
static IMAGES: Mutex<Vec<(String, Vec<u8>)>> = Mutex::new(Vec::new());
const KEEP: usize = 12;

#[derive(Clone, serde::Serialize)]
struct Copied {
    img: String,
    w: usize,
    h: usize,
    thumb: String,
    /// The images that can still be copied: the page forgets the others.
    kept: Vec<String>,
}

pub fn png(rgba: &[u8], w: usize, h: usize) -> Option<Vec<u8>> {
    let mut out = vec![];
    let mut encoder = png::Encoder::new(&mut out, w as u32, h as u32);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.set_compression(png::Compression::Fast);
    encoder.write_header().ok()?.write_image_data(rgba).ok()?;
    Some(out)
}

pub fn data_url(png: &[u8]) -> String {
    format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png))
}

pub fn unpack(bytes: &[u8]) -> Option<ImageData<'static>> {
    let mut reader = png::Decoder::new(std::io::Cursor::new(bytes)).read_info().ok()?;
    let mut rgba = vec![0; reader.output_buffer_size()?];
    let info = reader.next_frame(&mut rgba).ok()?;
    Some(ImageData { width: info.width as usize, height: info.height as usize, bytes: rgba.into() })
}

/// Averages blocks of pixels so the longest side is at most `max`.
pub fn shrink(rgba: &[u8], w: usize, h: usize, max: usize) -> (Vec<u8>, usize, usize) {
    let step = w.max(h).div_ceil(max).max(1);
    let (nw, nh) = (w.div_ceil(step), h.div_ceil(step));
    let mut out = Vec::with_capacity(nw * nh * 4);
    for y in 0..nh {
        for x in 0..nw {
            let (mut sum, mut count) = ([0u32; 4], 0);
            for py in y * step..((y + 1) * step).min(h) {
                for px in x * step..((x + 1) * step).min(w) {
                    let at = (py * w + px) * 4;
                    for c in 0..4 {
                        sum[c] += rgba[at + c] as u32;
                    }
                    count += 1;
                }
            }
            out.extend(sum.map(|s| (s / count) as u8));
        }
    }
    (out, nw, nh)
}

/// False when it is not among them.
fn bring_forward(images: &mut Vec<(String, Vec<u8>)>, id: &str) -> bool {
    let Some(at) = images.iter().position(|image| image.0 == id) else { return false };
    images[..=at].rotate_right(1);
    true
}

fn keep(images: &mut Vec<(String, Vec<u8>)>, id: String, full: Vec<u8>) {
    images.insert(0, (id, full));
    images.truncate(KEEP);
}

/// Encoding a big screenshot takes a moment, so it has its own thread.
pub fn add(app: AppHandle, image: ImageData<'static>) {
    let (w, h) = (image.width, image.height);
    if w == 0 || h == 0 || w * h > 40_000_000 || image.bytes.len() != w * h * 4 {
        return;
    }
    std::thread::spawn(move || {
        // Transparency may not survive the trip through the clipboard, so it does not count.
        let mut hash = std::collections::hash_map::DefaultHasher::new();
        (w, h).hash(&mut hash);
        for pixel in image.bytes.chunks_exact(4) {
            hash.write(&pixel[..3]);
        }
        let img = format!("{:016x}", hash.finish());
        let known = bring_forward(&mut IMAGES.lock().unwrap(), &img);
        if !known {
            let Some(full) = png(&image.bytes, w, h) else { return };
            keep(&mut IMAGES.lock().unwrap(), img.clone(), full);
        }
        let kept = IMAGES.lock().unwrap().iter().map(|image| image.0.clone()).collect();
        let (small, sw, sh) = shrink(&image.bytes, w, h, 160);
        if let Some(thumb) = png(&small, sw, sh) {
            let _ = app.emit("clip_image", Copied { img, w, h, thumb: data_url(&thumb), kept });
        }
    });
}

/// Where a pinned image is kept. The id comes from the page, so only our own format is accepted.
fn file(app: &AppHandle, id: &str) -> Option<PathBuf> {
    let valid = id.len() == 16 && id.bytes().all(|b| b.is_ascii_hexdigit());
    valid.then(|| app.path().app_local_data_dir().ok().map(|d| d.join("pinned").join(format!("{id}.png"))))?
}

fn find(app: &AppHandle, id: &str) -> Option<Vec<u8>> {
    let live = IMAGES.lock().unwrap().iter().find(|i| i.0 == id).map(|i| i.1.clone());
    live.or_else(|| std::fs::read(file(app, id)?).ok())
}

#[tauri::command(async)]
pub fn copy_image(app: AppHandle, id: String) -> bool {
    let Some(image) = find(&app, &id).and_then(|bytes| unpack(&bytes)) else { return false };
    Clipboard::new().and_then(|mut c| c.set_image(image)).is_ok()
}

#[tauri::command(async)]
pub fn pin_image(app: AppHandle, id: String, on: bool) -> bool {
    let Some(path) = file(&app, &id) else { return false };
    let Some(bytes) = find(&app, &id) else { return false };
    if on {
        return path.parent().is_some_and(|d| std::fs::create_dir_all(d).is_ok()) && std::fs::write(path, bytes).is_ok();
    }
    // Back to the history, which only lasts until the island closes.
    let mut images = IMAGES.lock().unwrap();
    if !images.iter().any(|i| i.0 == id) {
        images.insert(0, (id, bytes));
    }
    std::fs::remove_file(path).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_image_survives_packing() {
        let rgba: Vec<u8> = (0..3 * 2 * 4).map(|i| i as u8).collect();
        let back = unpack(&png(&rgba, 3, 2).unwrap()).unwrap();
        assert_eq!((back.width, back.height, back.bytes.to_vec()), (3, 2, rgba));
    }

    #[test]
    fn the_newest_images_are_kept_and_one_copied_again_comes_first() {
        let mut images = vec![];
        (0..=KEEP).for_each(|n| keep(&mut images, n.to_string(), vec![]));
        assert_eq!((images.len(), images[0].0.as_str()), (KEEP, KEEP.to_string().as_str()));
        assert!(!bring_forward(&mut images, "0") && bring_forward(&mut images, "3"));
        assert_eq!((images[0].0.as_str(), images[1].0.as_str(), images.len()), ("3", KEEP.to_string().as_str(), KEEP));
    }

    #[test]
    fn shrinking_keeps_the_shape_and_averages() {
        let rgba = [[0u8, 0, 0, 255], [200, 100, 0, 255]].concat().repeat(160);
        let (small, w, h) = shrink(&rgba, 320, 1, 160);
        assert_eq!((w, h, &small[..4]), (160, 1, &[100u8, 50, 0, 255][..]));
    }
}
