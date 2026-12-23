//! Where captures are kept, how they are named, and what is told about each one.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

/// What was captured since the island opened: the page can only ask for changes to these.
static MADE: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
const THUMB: usize = 280;

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind { Photo, Video, Gif }

#[derive(serde::Serialize, Clone)]
pub struct Made { pub path: PathBuf, pub kind: Kind, pub thumb: String, pub w: usize, pub h: usize, pub bytes: u64, pub seconds: f64 }

/// What the page chose: a folder of its own, or none for the usual one, and the names in its language.
#[derive(serde::Deserialize, Clone)]
pub struct Naming { pub folder: Option<PathBuf>, pub usual: String, pub name: String }

/// Characters Windows does not take in a name are replaced: the text comes from the page.
fn clean(name: &str) -> String {
    name.chars().map(|c| if c.is_control() || r#"<>:"/\|?*"#.contains(c) { '-' } else { c }).collect::<String>().trim().trim_end_matches('.').to_string()
}

/// "name.png", or "name (2).png": an existing file is never touched.
pub fn free_path(folder: &Path, name: &str, extension: &str) -> PathBuf {
    (1..).map(|n| folder.join(if n == 1 { format!("{name}.{extension}") } else { format!("{name} ({n}).{extension}") })).find(|path| !path.exists()).unwrap()
}

pub fn new_path(app: &AppHandle, naming: &Naming, is_video: bool) -> Result<PathBuf, String> {
    let usual = || {
        let home = if is_video { app.path().video_dir() } else { app.path().picture_dir() };
        home.map(|home| home.join(clean(&naming.usual))).map_err(|e| e.to_string())
    };
    // A folder on a drive that was taken out is not worth losing the capture for.
    let folder = match naming.folder.as_ref().filter(|folder| folder.is_absolute() && std::fs::create_dir_all(folder).is_ok()) {
        Some(folder) => folder.clone(),
        None => usual()?,
    };
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = free_path(&folder, &clean(&naming.name), if is_video { "mp4" } else { "png" });
    // Kept in the downloads folder, it would be announced as a download.
    crate::files::OWN.lock().unwrap().push(path.clone());
    Ok(path)
}

/// Beside the file it came from.
pub fn sibling(path: &Path, extension: &str) -> PathBuf {
    let made = free_path(path.parent().unwrap_or(Path::new("")), &path.file_stem().unwrap_or_default().to_string_lossy(), extension);
    crate::files::OWN.lock().unwrap().push(made.clone());
    made
}

pub fn known(path: &Path) -> Result<(), String> {
    MADE.lock().unwrap().iter().any(|made| made == path).then_some(()).ok_or_else(|| "not a capture of this island".into())
}

pub fn thumb_of(rgba: &[u8], w: usize, h: usize) -> String {
    let (small, sw, sh) = crate::clips::shrink(rgba, w, h, THUMB);
    crate::clips::png(&small, sw, sh).map(|png| crate::clips::data_url(&png)).unwrap_or_default()
}

pub fn announce(path: PathBuf, kind: Kind, thumb: String, (w, h): (usize, usize), seconds: f64) -> Made {
    MADE.lock().unwrap().push(path.clone());
    let bytes = std::fs::metadata(&path).map_or(0, |file| file.len());
    Made { path, kind, thumb, w, h, bytes, seconds }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_is_made_safe() {
        assert_eq!(clean(r"Captura 23/12 10:24 ..\x."), "Captura 23-12 10-24 ..-x");
    }

    #[test]
    fn an_existing_capture_is_never_replaced() {
        let folder = std::env::temp_dir().join(format!("island-names-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("a.png"), "mine").unwrap();
        assert_eq!(free_path(&folder, "a", "png"), folder.join("a (2).png"));
        assert_eq!(free_path(&folder, "a", "mp4"), folder.join("a.mp4"));
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn only_captures_of_the_island_can_be_changed() {
        assert!(known(Path::new(r"C:\Windows\win.ini")).is_err());
    }
}
