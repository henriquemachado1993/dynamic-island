//! Follows the downloads folder: what is still arriving and what has just finished.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Each file with its size and age.
type Listing = HashMap<PathBuf, (u64, Duration)>;

pub struct News {
    pub in_progress: Vec<(String, u64)>,
    pub finished: Vec<PathBuf>,
}

pub struct Downloads {
    folder: PathBuf,
    /// None until the folder is read for the first time: what is already there is not news.
    known: Option<HashSet<PathBuf>>,
}

fn is_partial(name: &str) -> bool {
    [".crdownload", ".part", ".partial", ".opdownload", ".tmp"].iter().any(|e| name.ends_with(e))
}

/// On Windows the listing already carries size and age. None when the folder could not be read.
fn list(folder: &Path) -> Option<Listing> {
    let entries = std::fs::read_dir(folder).ok()?.collect::<Result<Vec<_>, _>>().ok()?;
    let read = |entry: std::fs::DirEntry| {
        let meta = entry.metadata().ok()?;
        let age = meta.modified().ok()?.elapsed().unwrap_or_default();
        meta.is_file().then(|| (entry.path(), (meta.len(), age)))
    };
    Some(entries.into_iter().filter_map(read).collect())
}

/// Unfinished downloads still being written, always in the same order.
fn in_progress(files: &Listing) -> Vec<(String, u64)> {
    let mut found: Vec<_> = files
        .iter()
        .filter_map(|(path, &(size, age))| {
            let name = path.file_name()?.to_string_lossy().into_owned();
            (is_partial(&name) && !name.ends_with(".tmp") && age < Duration::from_secs(30)).then_some((name, size))
        })
        .collect();
    found.sort();
    found
}

fn is_announced(path: &Path) -> bool {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    !is_partial(&name) && !name.starts_with('.') && !crate::files::OWN.lock().unwrap().iter().any(|own| own == path)
}

impl Downloads {
    pub fn new(folder: PathBuf) -> Self {
        let known = list(&folder).map(|files| files.into_keys().collect());
        Downloads { folder, known }
    }

    /// None when the folder could not be read: that is not the same as being empty.
    pub fn look(&mut self) -> Option<News> {
        list(&self.folder).map(|files| self.compare(files))
    }

    fn compare(&mut self, files: Listing) -> News {
        let in_progress = in_progress(&files);
        let Some(known) = &mut self.known else {
            self.known = Some(files.into_keys().collect());
            return News { in_progress, finished: vec![] };
        };
        // A file already known may be empty for an instant while it is saved.
        known.retain(|path| files.contains_key(path));
        // Empty files are browser placeholders: they only count once something is in them.
        let filled = files.into_iter().filter(|(_, (size, _))| *size > 0).map(|(path, _)| path);
        let new: Vec<_> = filled.filter(|path| known.insert(path.clone())).collect();
        News { in_progress, finished: new.into_iter().filter(|path| is_announced(path)).collect() }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn files(sizes: &[(&str, u64)]) -> Listing {
        sizes.iter().map(|&(name, size)| (PathBuf::from(name), (size, Duration::from_secs(1)))).collect()
    }

    #[test]
    fn every_live_download_is_listed_in_order() {
        let mut found = files(&[("b.zip.crdownload", 20), ("a.iso.part", 10), ("scratch.tmp", 5), ("done.pdf", 5)]);
        found.insert("stalled.crdownload".into(), (5, Duration::from_secs(60)));
        assert_eq!(in_progress(&found), [("a.iso.part".to_string(), 10), ("b.zip.crdownload".to_string(), 20)]);
    }

    #[test]
    fn a_file_is_told_once_even_when_it_is_empty_for_an_instant() {
        let mut downloads = Downloads { folder: PathBuf::new(), known: Some(HashSet::from(["old.txt".into()])) };
        let mut finished = |sizes: &[(&str, u64)]| downloads.compare(files(sizes)).finished;
        assert!(finished(&[("old.txt", 1), ("new.pdf", 0)]).is_empty());
        assert_eq!(finished(&[("old.txt", 0), ("new.pdf", 9)]), [PathBuf::from("new.pdf")]);
        assert!(finished(&[("old.txt", 2), ("new.pdf", 0)]).is_empty());
        assert!(finished(&[("old.txt", 2), ("new.pdf", 9)]).is_empty());
    }

    #[test]
    fn a_folder_that_could_not_be_read_makes_nothing_news() {
        let folder = std::env::temp_dir().join(format!("island-downloads-{}", std::process::id()));
        let mut downloads = Downloads::new(folder.clone());
        assert!(downloads.look().is_none());
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("old.txt"), "x").unwrap();
        assert!(downloads.look().unwrap().finished.is_empty());
        let away = folder.with_extension("away");
        std::fs::rename(&folder, &away).unwrap();
        assert!(downloads.look().is_none());
        std::fs::rename(&away, &folder).unwrap();
        assert!(downloads.look().unwrap().finished.is_empty());
        std::fs::write(folder.join("new.txt"), "x").unwrap();
        assert_eq!(downloads.look().unwrap().finished, [folder.join("new.txt")]);
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
