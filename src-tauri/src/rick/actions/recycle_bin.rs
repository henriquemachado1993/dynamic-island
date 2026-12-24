//! Bringing back what went to the Recycle Bin. There each thing is a pair: `$Rabc.txt`, what it was, and `$Iabc.txt`,
//! where it came from.

use super::shell_move::Moved;
use std::path::{Path, PathBuf};
use windows::core::HSTRING;
use windows::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_WRITE_THROUGH};

fn note_of(kept: &Path) -> Option<PathBuf> {
    Some(kept.with_file_name(format!("$I{}", kept.file_name()?.to_str()?.strip_prefix("$R")?)))
}

/// To the place it was. Something new there with the same name is never written over.
pub fn bring_back(gone: &[Moved]) -> Result<(), String> {
    let mut missing = 0;
    for Moved { from, to } in gone {
        let Some(note) = note_of(to) else { missing += 1; continue };
        if let Some(folder) = from.parent() { let _ = std::fs::create_dir_all(folder); }
        // Without the flag to replace, this fails when the name is taken.
        let is_back = unsafe { MoveFileExW(&HSTRING::from(to.as_os_str()), &HSTRING::from(from.as_os_str()), MOVEFILE_WRITE_THROUGH) }.is_ok();
        if is_back { let _ = std::fs::remove_file(note); } else { missing += 1 }
    }
    if missing == 0 { Ok(()) } else { Err(format!("{missing} could not come back and may still be in the Recycle Bin")) }
}

#[cfg(test)]
pub mod tests {
    use super::super::places::tests::Computer;
    use super::super::shell_move::{perform, Step};
    use super::*;
    use crate::rick::minds::Stop;
    use std::fs::read_to_string;

    /// Takes what a test left in the real bin out of it: only what came from the temporary folder of that test.
    pub fn forget(origin: &str) {
        let Ok(bins) = std::fs::read_dir(r"C:\$Recycle.Bin") else { return };
        for note in bins.flatten().flat_map(|bin| std::fs::read_dir(bin.path()).into_iter().flatten().flatten()).map(|entry| entry.path()) {
            let Some(name) = note.file_name().and_then(|name| name.to_str()).and_then(|name| name.strip_prefix("$I")) else { continue };
            let came_from: Vec<_> = std::fs::read(&note).unwrap_or_default().chunks_exact(2).map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect();
            if !String::from_utf16_lossy(&came_from).contains(&format!("\\{origin}\\")) { continue }
            let kept = note.with_file_name(format!("$R{name}"));
            let _ = if kept.is_dir() { std::fs::remove_dir_all(kept) } else { std::fs::remove_file(kept) };
            let _ = std::fs::remove_file(note);
        }
    }

    #[test]
    fn what_was_recycled_comes_back_whole() {
        let computer = Computer::new("bin");
        let (file, inside) = (computer.put("Documents/luz ção.txt", "one"), computer.put("Documents/trip/deep/b.txt", "two"));
        let folder = computer.home().join("Documents/trip");
        let paths = [file.canonicalize().unwrap(), folder.canonicalize().unwrap()].map(|path| PathBuf::from(path.to_str().unwrap().trim_start_matches(r"\\?\")));
        let gone = perform(paths.iter().map(|from| Step::Recycle { from: from.clone() }).collect(), &Stop::default());
        assert_eq!((gone.trouble, gone.moved.len(), file.exists(), folder.exists()), (None, 2, false, false));
        let kept: Vec<_> = gone.moved.iter().flat_map(|one| [one.to.clone(), note_of(&one.to).unwrap()]).collect();
        assert!(kept.iter().all(|path| path.exists()));
        bring_back(&gone.moved).unwrap();
        assert_eq!((read_to_string(&file).unwrap().as_str(), read_to_string(&inside).unwrap().as_str()), ("one", "two"));
        assert!(kept.iter().all(|path| !path.exists()));
    }

    #[test]
    fn coming_back_does_not_write_over_what_is_new() {
        let computer = Computer::new("bin-new");
        let file = computer.put("Documents/a.txt", "old");
        let from = PathBuf::from(file.canonicalize().unwrap().to_str().unwrap().trim_start_matches(r"\\?\"));
        let gone = perform(vec![Step::Recycle { from }], &Stop::default());
        std::fs::write(&file, "new").unwrap();
        assert!(bring_back(&gone.moved).is_err());
        assert_eq!(read_to_string(&file).unwrap(), "new");
        std::fs::remove_file(&file).unwrap();
        bring_back(&gone.moved).unwrap();
        assert_eq!(read_to_string(&file).unwrap(), "old");
    }
}
