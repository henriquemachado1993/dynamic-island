//! What the page can ask of the captures.

use super::made_files::{announce, known, new_path, sibling, thumb_of, Kind, Made, Naming};
use super::overlay::{self, Choosing, Reach};
use super::recorder::{News, Order, Plan, Recorder};
use super::{encoder::SECOND, graphics::Graphics, source::Source, video_file};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

#[derive(Default)]
pub struct Recording(Mutex<Option<(Recorder, PathBuf)>>);

/// The windows of the island take a moment to leave what Windows draws for captures.
const HIDES_IN: Duration = Duration::from_millis(80);

fn text(e: impl ToString) -> String {
    e.to_string()
}

#[tauri::command(async)]
pub fn choose_area(app: AppHandle, keys: State<crate::shortcut::Keys>, reach: Reach) -> Result<(), String> {
    keys.hold_capture_keys(true);
    overlay::open(&app, reach).map_err(|e| { overlay::leave(&app); keys.hold_capture_keys(false); text(e) })
}

#[tauri::command(async)]
pub fn leave_choosing(app: AppHandle, keys: State<crate::shortcut::Keys>) {
    keys.hold_capture_keys(false);
    overlay::leave(&app);
}

/// Without choosing: the whole screen where the pointer is.
#[tauri::command(async)]
pub fn choose_this_screen(app: AppHandle, choosing: State<Choosing>) -> Result<(), String> {
    let (target, place) = overlay::screen_in_use(&app).map_err(text)?;
    if let Some(island) = app.get_webview_window("main") {
        overlay::hide_from_captures(&island, true);
        std::thread::sleep(HIDES_IN);
    }
    let mut choice = choosing.0.lock().unwrap();
    (choice.target, choice.place) = (Some(target), Some(place));
    Ok(())
}

/* ---------- pictures ---------- */

pub fn copy_picture(rgba: &[u8], w: usize, h: usize) -> bool {
    arboard::Clipboard::new().and_then(|mut board| board.set_image(arboard::ImageData { width: w, height: h, bytes: rgba.into() })).is_ok()
}

#[tauri::command(async)]
pub fn take_photo(app: AppHandle, keys: State<crate::shortcut::Keys>, choosing: State<Choosing>, naming: Naming, cursor: bool, copy: bool) -> Result<Made, String> {
    let target = choosing.0.lock().unwrap().target.take().ok_or("nothing chosen")?;
    keys.hold_capture_keys(false);
    let shot = || -> Result<Made, String> {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let graphics = Graphics::new().map_err(text)?;
        let mut source = Source::open(&graphics, target, cursor).map_err(text)?;
        source.wait_first(&graphics).map_err(text)?;
        let (rgba, w, h) = graphics.read(&source.held).map_err(text)?;
        overlay::close(&app);
        let path = new_path(&app, &naming, false)?;
        std::fs::write(&path, crate::clips::png(&rgba, w, h).ok_or("no picture")?).map_err(text)?;
        if copy {
            copy_picture(&rgba, w, h);
        }
        Ok(announce(path, Kind::Photo, thumb_of(&rgba, w, h), (w, h), 0.0))
    }();
    overlay::leave(&app);
    shot
}

/* ---------- videos ---------- */

#[derive(serde::Deserialize)]
pub struct Wishes { cursor: bool, clicks: bool, sound: bool, microphone: bool, fps: u32, tallest: Option<u32> }

fn drafts(app: &AppHandle) -> Result<PathBuf, String> {
    let folder = app.path().app_local_data_dir().map_err(text)?.join("recording");
    std::fs::create_dir_all(&folder).map_err(text)?;
    Ok(folder)
}

#[tauri::command(async)]
pub fn start_recording(app: AppHandle, keys: State<crate::shortcut::Keys>, choosing: State<Choosing>, recording: State<Recording>, wishes: Wishes) -> Result<(), String> {
    let mut current = recording.0.lock().unwrap();
    if current.is_some() {
        return Err("already recording".into());
    }
    let (target, origin) = {
        let choice = choosing.0.lock().unwrap();
        (choice.target.ok_or("nothing chosen")?, choice.place.map_or((0, 0), |place| (place.0, place.1)))
    };
    keys.hold_capture_keys(false);
    overlay::become_frame(&app).map_err(text)?;
    let draft = super::made_files::free_path(&drafts(&app)?, "draft", "mp4");
    let plan = Plan {
        target, origin, draft: draft.clone(), cursor: wishes.cursor, clicks: wishes.clicks, sound: wishes.sound, microphone: wishes.microphone,
        fps: if wishes.fps == 60 { 60 } else { 30 }, tallest: wishes.tallest.map(|tallest| tallest.clamp(240, 4096)),
    };
    let teller = app.clone();
    let (ready, is_ready) = std::sync::mpsc::channel();
    let recorder = Recorder::start(plan, move |news| {
        let _ = match news {
            News::Started => { let _ = ready.send(()); Ok(()) }
            News::MicrophoneRefused => teller.emit("recording", "nomic"),
            News::Ended => teller.emit("recording", "ended"),
        };
    });
    // Dropping its side without a word means it could not even begin.
    if is_ready.recv_timeout(Duration::from_secs(10)).is_err() {
        overlay::leave(&app);
        // Waiting for a thread that may be stuck would freeze the island too.
        std::thread::spawn(move || { let _ = recorder.finish().map_err(|e| crate::problem_log::note("recording", || e.to_string())); let _ = std::fs::remove_file(draft); });
        return Err("could not start".into());
    }
    *current = Some((recorder, draft));
    Ok(())
}

#[tauri::command]
pub fn pause_recording(recording: State<Recording>, on: bool) {
    if let Some((recorder, _)) = recording.0.lock().unwrap().as_ref() {
        recorder.tell(Order::Pause(on));
    }
}

#[tauri::command]
pub fn recording_microphone(recording: State<Recording>, on: bool) {
    if let Some((recorder, _)) = recording.0.lock().unwrap().as_ref() {
        recorder.tell(Order::Microphone(on));
    }
}

/// The draft becomes a video any program opens. If that fails, the draft itself is kept: it plays in most of them.
fn keep_draft(draft: &PathBuf, path: PathBuf) -> Result<(PathBuf, i64), String> {
    if let Ok(time) = video_file::copy_part(draft, &path, 0, None) {
        let _ = std::fs::remove_file(draft);
        return Ok((path, time));
    }
    let _ = std::fs::remove_file(&path);
    // In the same drive this takes no room, and a full one is why a copy fails the most.
    if std::fs::rename(draft, &path).is_ok() {
        return Ok((path, 0));
    }
    std::fs::copy(draft, &path).map_err(|e| { let _ = std::fs::remove_file(&path); text(e) })?;
    let _ = std::fs::remove_file(draft);
    Ok((path, 0))
}

/// None when there is nothing to save yet. The draft goes away only when it was saved, or when it cannot be read: that
/// one would not be read tomorrow either. With the drive full, it waits for the next time.
fn save_left_over(draft: &PathBuf, new_path: impl FnOnce() -> Result<PathBuf, String>) -> Option<(PathBuf, i64)> {
    if !video_file::is_readable(draft) {
        let _ = std::fs::remove_file(draft);
        return None;
    }
    new_path().and_then(|path| keep_draft(draft, path)).inspect_err(|why| crate::problem_log::note("recording left over", || why.clone())).ok()
}

#[tauri::command(async)]
pub fn stop_recording(app: AppHandle, recording: State<Recording>, naming: Naming, keep: bool, copy: bool) -> Result<Option<Made>, String> {
    let Some((recorder, draft)) = recording.0.lock().unwrap().take() else { return Err("not recording".into()) };
    let recorded = recorder.finish();
    overlay::leave(&app);
    if !keep {
        let _ = std::fs::remove_file(draft);
        return Ok(None);
    }
    let (path, time) = keep_draft(&draft, new_path(&app, &naming, true)?)?;
    // A recording that ended badly is still worth keeping.
    let (thumb, size, time) = match recorded {
        Ok(recorded) => {
            let (thumb, w, h) = recorded.cover.map_or_else(Default::default, |(rgba, w, h)| (thumb_of(&rgba, w, h), w, h));
            (thumb, (w, h), recorded.time)
        }
        Err(_) => (String::new(), (0, 0), time),
    };
    if copy {
        copy_file(path.clone());
    }
    Ok(Some(announce(path, Kind::Video, thumb, size, time as f64 / SECOND as f64)))
}

/// What was being recorded when the computer or the island stopped.
#[tauri::command(async)]
pub fn recover_recording(app: AppHandle, recording: State<Recording>, naming: Naming) -> Option<Made> {
    if recording.0.lock().unwrap().is_some() {
        return None;
    }
    let mut last = None;
    for draft in std::fs::read_dir(drafts(&app).ok()?).ok()?.flatten().map(|entry| entry.path()) {
        if let Some((path, time)) = save_left_over(&draft, || new_path(&app, &naming, true)) {
            last = Some(announce(path, Kind::Video, String::new(), (0, 0), time as f64 / SECOND as f64));
        }
    }
    last
}

/// The island is closing: the recording is closed too, and saved the next time it opens.
pub fn leave(app: &AppHandle) {
    let current = app.state::<Recording>().0.lock().unwrap().take();
    if let Some((recorder, _)) = current {
        let _ = recorder.finish();
    }
}

/* ---------- what is done with one ---------- */

#[tauri::command(async)]
pub fn copy_file(path: PathBuf) -> bool {
    arboard::Clipboard::new().and_then(|mut board| board.set().file_list(&[path])).is_ok()
}

#[tauri::command(async)]
pub fn copy_capture(path: PathBuf) -> Result<(), String> {
    known(&path)?;
    let done = match std::fs::read(&path).ok().filter(|_| path.extension().is_some_and(|e| e == "png")).and_then(|png| crate::clips::unpack(&png)) {
        Some(image) => copy_picture(&image.bytes, image.width, image.height),
        None => path.exists() && copy_file(path),
    };
    done.then_some(()).ok_or_else(|| "not copied".into())
}

/// `start` and `end` in seconds. The original stays.
#[tauri::command(async)]
pub fn cut_video(path: PathBuf, start: f64, end: f64) -> Result<Made, String> {
    known(&path)?;
    let made = sibling(&path, "mp4");
    let ticks = |seconds: f64| (seconds.max(0.0) * SECOND as f64) as i64;
    match video_file::copy_part(&path, &made, ticks(start), Some(ticks(end))) {
        Ok(time) if time > 0 => Ok(announce(made, Kind::Video, String::new(), (0, 0), time as f64 / SECOND as f64)),
        other => {
            let _ = std::fs::remove_file(made);
            Err(other.err().map_or("nothing left".into(), text))
        }
    }
}

#[tauri::command(async)]
pub fn video_strip(path: PathBuf) -> Result<Vec<String>, String> {
    known(&path)?;
    let pictures = video_file::strip(&path, 8, 120).map_err(text)?;
    Ok(pictures.iter().map(|(rgba, w, h)| thumb_of(rgba, *w, *h)).collect())
}

#[tauri::command(async)]
pub fn make_gif(path: PathBuf) -> Result<Made, String> {
    known(&path)?;
    let made = sibling(&path, "gif");
    video_file::make_gif(&path, &made).map_err(|e| { let _ = std::fs::remove_file(&made); text(e) })?;
    Ok(announce(made, Kind::Gif, String::new(), (0, 0), 0.0))
}

/// The words in a picture, read by Windows on this computer.
#[tauri::command(async)]
pub fn read_words(path: PathBuf) -> Result<String, String> {
    known(&path)?;
    super::words::words_in(&path).map_err(text)
}

#[tauri::command(async)]
pub fn pick_folder(app: AppHandle) -> Option<PathBuf> {
    super::folder_picker::pick(app.get_webview_window("main")?.hwnd().ok()?.0 as isize)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A place of its own, with a draft that has these bytes.
    fn draft_with(name: &str, bytes: &[u8]) -> (PathBuf, PathBuf) {
        let folder = std::env::temp_dir().join(format!("island-draft-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let draft = folder.join("draft.mp4");
        std::fs::write(&draft, bytes).unwrap();
        (folder, draft)
    }

    #[test]
    fn a_draft_that_could_not_be_saved_stays() {
        let (folder, draft) = draft_with("stays", b"a video");
        assert!(keep_draft(&draft, folder.join("not there").join("a.mp4")).is_err());
        assert_eq!(std::fs::read(&draft).unwrap(), b"a video");
        let (path, _) = keep_draft(&draft, folder.join("a.mp4")).unwrap();
        assert!(std::fs::read(path).unwrap() == b"a video" && !draft.exists());
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn only_a_draft_that_cannot_be_read_is_thrown_away() {
        for bytes in [&b""[..], b"cut before its beginning"] {
            let (folder, draft) = draft_with("broken", bytes);
            assert!(save_left_over(&draft, || panic!("nothing to save")).is_none() && !draft.exists());
            std::fs::remove_dir_all(folder).unwrap();
        }
    }
}
