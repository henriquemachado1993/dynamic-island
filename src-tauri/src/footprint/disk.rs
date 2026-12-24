//! The size of a folder with everything inside.

use std::path::Path;

/// What cannot be read counts as nothing. Links are not followed, so nothing outside is counted.
pub fn size_of_folder(folder: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(folder) else { return 0 };
    entries.flatten().map(|entry| match entry.metadata() {
        Ok(about) if about.is_dir() => size_of_folder(&entry.path()),
        Ok(about) if about.is_file() => about.len(),
        _ => 0,
    }).sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folders_inside_count_and_a_missing_one_is_empty() {
        let folder = std::env::temp_dir().join(format!("island-disk-{}", std::process::id()));
        std::fs::create_dir_all(folder.join("inside")).unwrap();
        std::fs::write(folder.join("a"), [0; 10]).unwrap();
        std::fs::write(folder.join("inside/b"), [0; 5]).unwrap();
        assert_eq!(size_of_folder(&folder), 15);
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(size_of_folder(&folder), 0);
    }
}
