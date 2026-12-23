//! The window where a captured picture is drawn on.

use super::made_files::{announce, known, sibling, thumb_of, Kind};
use base64::Engine;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const LABEL: &str = "capture-mark";
/// The bar of tools and the room around the picture.
const AROUND: (f64, f64) = (32.0, 88.0);
const SMALLEST: (f64, f64) = (680.0, 420.0);

#[derive(Default)]
pub struct Marking(Mutex<Option<PathBuf>>);

fn size_for((w, h): (f64, f64), screen: (f64, f64)) -> (f64, f64) {
    ((w + AROUND.0).clamp(SMALLEST.0, (screen.0 * 0.9).max(SMALLEST.0)), (h + AROUND.1).clamp(SMALLEST.1, (screen.1 * 0.85).max(SMALLEST.1)))
}

#[tauri::command(async)]
pub fn open_marking(app: AppHandle, marking: State<Marking>, path: PathBuf) -> Result<(), String> {
    known(&path)?;
    let text = |e: tauri::Error| e.to_string();
    let picture = std::fs::File::open(&path).ok().and_then(|file| png::Decoder::new(std::io::BufReader::new(file)).read_info().ok());
    let picture = picture.map(|reader| (reader.info().width as f64, reader.info().height as f64)).ok_or("not a picture")?;
    *marking.0.lock().unwrap() = Some(path);
    if let Some(old) = app.get_webview_window(LABEL) {
        old.destroy().map_err(text)?;
    }
    let island = app.get_webview_window("main").ok_or("no island")?;
    let screen = island.current_monitor().map_err(text)?.ok_or("no screen")?;
    let scale = screen.scale_factor();
    let (w, h) = size_for((picture.0 / scale, picture.1 / scale), (screen.size().width as f64 / scale, screen.size().height as f64 / scale));
    // It shows itself when the picture is ready.
    let window = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("mark.html".into())).title("Dynamic Island").visible(false).inner_size(w, h).build().map_err(text)?;
    window.set_min_size(Some(LogicalSize::new(SMALLEST.0, SMALLEST.1))).map_err(text)?;
    window.center().map_err(text)
}

#[tauri::command(async)]
pub fn marking_picture(marking: State<Marking>) -> Result<String, String> {
    let path = marking.0.lock().unwrap().clone().ok_or("nothing to draw on")?;
    std::fs::read(path).map(|png| crate::clips::data_url(&png)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn show_marking(window: WebviewWindow, title: String) -> tauri::Result<()> {
    window.set_title(&title)?;
    window.show()?;
    window.set_focus()
}

#[tauri::command]
pub fn close_marking(app: AppHandle) -> tauri::Result<()> {
    app.get_webview_window(LABEL).map_or(Ok(()), |window| window.close())
}

#[tauri::command(async)]
pub fn save_marked(app: AppHandle, marking: State<Marking>, picture: String) -> Result<(), String> {
    let path = marking.0.lock().unwrap().clone().ok_or("nothing to draw on")?;
    let png = base64::engine::general_purpose::STANDARD.decode(picture).map_err(|e| e.to_string())?;
    let image = crate::clips::unpack(&png).ok_or("not a picture")?;
    let made = sibling(&path, "png");
    std::fs::write(&made, &png).map_err(|e| e.to_string())?;
    let (w, h) = (image.width, image.height);
    let thumb = thumb_of(&image.bytes, w, h);
    super::commands::copy_picture(&image.bytes, w, h);
    app.emit_to("main", "marked", announce(made, Kind::Photo, thumb, (w, h), 0.0)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::size_for;

    #[test]
    fn the_window_fits_the_picture_and_the_screen() {
        assert_eq!(size_for((1000.0, 600.0), (1920.0, 1080.0)), (1032.0, 688.0));
        assert_eq!(size_for((5000.0, 5000.0), (1920.0, 1080.0)), (1728.0, 918.0));
        assert_eq!(size_for((20.0, 20.0), (1920.0, 1080.0)), (680.0, 420.0));
    }
}
