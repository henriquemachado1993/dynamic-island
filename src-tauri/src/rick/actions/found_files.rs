//! A file or folder as it was when the user was asked about it.

use super::places::Places;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};
use windows::Win32::Foundation::{FILETIME, SYSTEMTIME};
use windows::Win32::System::Time::{FileTimeToSystemTime, SystemTimeToTzSpecificLocalTime};

/// Counting what is in a folder stops here. It is enough for the folders people keep things in.
const MOST_COUNTED: u64 = 100_000;
const COUNTS_WITHIN: Duration = Duration::from_secs(4);

#[derive(Clone, PartialEq, Debug)]
pub struct Seen { pub path: PathBuf, pub is_folder: bool, files: u64, bytes: u64, changed: Option<SystemTime>, pub is_counted: bool }

fn count(folder: &Path) -> (u64, u64, bool) {
    let (started, mut left, mut files, mut bytes) = (Instant::now(), vec![folder.to_path_buf()], 0, 0);
    while let Some(folder) = left.pop() {
        let Ok(entries) = std::fs::read_dir(folder) else { return (files, bytes, false) };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else { return (files, bytes, false) };
            if kind.is_dir() { left.push(entry.path()) } else { files += 1; bytes += entry.metadata().map_or(0, |about| about.len()) }
        }
        if files > MOST_COUNTED || started.elapsed() > COUNTS_WITHIN { return (files, bytes, false) }
    }
    (files, bytes, true)
}

impl Seen {
    pub fn look(path: &Path) -> Result<Self, String> {
        let about = path.metadata().map_err(|_| "it is not there any more")?;
        let (files, bytes, is_counted) = if about.is_dir() { count(path) } else { (1, about.len(), true) };
        Ok(Seen { path: path.to_path_buf(), is_folder: about.is_dir(), files, bytes, changed: about.modified().ok(), is_counted })
    }
    /// Without counting what is inside, for what is only opened.
    pub fn look_at_name(path: &Path) -> Self {
        let about = path.metadata().ok();
        Seen { path: path.to_path_buf(), is_folder: path.is_dir(), files: 1, bytes: about.as_ref().map_or(0, |about| about.len()), changed: about.and_then(|about| about.modified().ok()), is_counted: false }
    }
    pub fn name(&self) -> String {
        self.path.file_name().unwrap_or(self.path.as_os_str()).to_string_lossy().into_owned()
    }
    pub fn facts(&self, places: &Places) -> Value {
        json!({ "name": self.name(), "folder": self.path.parent().map(|folder| places.spoken(folder)).unwrap_or_default(), "is_folder": self.is_folder, "files": self.files, "bytes": self.bytes, "is_counted": self.is_counted })
    }
    /// Whether what the user said yes to is still what is there.
    pub fn is_the_same(&self) -> bool {
        Seen::look(&self.path).is_ok_and(|now| if self.is_counted { now == *self } else { now.changed == self.changed && now.is_folder == self.is_folder })
    }
}
pub const CHANGED: &str = "it changed after the user was asked, so nothing was done. Look at it again and ask once more";
pub fn still_the_same(seen: &[Seen]) -> Result<(), String> {
    if seen.iter().all(Seen::is_the_same) { Ok(()) } else { Err(CHANGED.into()) }
}

/// "2026-12-24T09:00", in the time of the user.
pub fn local_time(time: SystemTime) -> Option<String> {
    const FROM_1601: u64 = 11_644_473_600;
    let ticks = (time.duration_since(SystemTime::UNIX_EPOCH).ok()?.as_secs() + FROM_1601) * 10_000_000;
    let file_time = FILETIME { dwLowDateTime: ticks as u32, dwHighDateTime: (ticks >> 32) as u32 };
    let (mut everywhere, mut here) = (SYSTEMTIME::default(), SYSTEMTIME::default());
    unsafe {
        FileTimeToSystemTime(&file_time, &mut everywhere).ok()?;
        SystemTimeToTzSpecificLocalTime(None, &everywhere, &mut here).ok()?;
    }
    Some(format!("{:04}-{:02}-{:02}T{:02}:{:02}", here.wYear, here.wMonth, here.wDay, here.wHour, here.wMinute))
}

#[cfg(test)]
mod tests {
    use super::super::places::tests::Computer;
    use super::*;

    #[test]
    fn a_change_after_the_question_is_noticed() {
        let computer = Computer::new("seen");
        let file = computer.put("Documents/trip/a.txt", "one");
        let (alone, folder) = (Seen::look(&file).unwrap(), Seen::look(file.parent().unwrap()).unwrap());
        assert!(still_the_same(&[alone.clone(), folder.clone()]).is_ok());
        computer.put("Documents/trip/deep/b.txt", "two");
        assert!(alone.is_the_same() && !folder.is_the_same());
        std::fs::write(&file, "another").unwrap();
        assert!(!alone.is_the_same());
        std::fs::remove_file(&file).unwrap();
        assert!(!alone.is_the_same());
    }

    #[test]
    fn the_time_of_a_file_is_written_as_the_ai_reads_it() {
        assert_eq!(local_time(SystemTime::now()).unwrap().len(), 16);
    }
}
