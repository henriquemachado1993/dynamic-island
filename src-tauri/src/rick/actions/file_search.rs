//! Finding files by name, kind and date. Only names, sizes and dates come out of here, never what is written inside.

use super::found_files::local_time;
use super::places::Places;
use super::plain_words::closeness;
use super::{text, Done, Prepared};
use serde_json::{json, Value};
use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

const LOOKS_FOR: Duration = Duration::from_secs(5);
const MOST_FOUND: usize = 20;
const A_DAY: Duration = Duration::from_secs(86400);
/// Thousands of files that nobody saved by hand.
const FULL_OF_PARTS: &[&str] = &["node_modules", "steamapps", "xboxgames", "site-packages", "__pycache__", "vendor", "target"];
pub const KINDS: &[&str] = &["document", "pdf", "sheet", "slides", "picture", "video", "sound", "zip", "program", "folder"];

fn endings(kind: &str) -> &'static [&'static str] {
    match kind {
        "document" => &["pdf", "doc", "docx", "odt", "rtf", "txt", "md", "epub"],
        "pdf" => &["pdf"],
        "sheet" => &["xls", "xlsx", "xlsm", "ods", "csv"],
        "slides" => &["ppt", "pptx", "odp"],
        "picture" => &["jpg", "jpeg", "png", "gif", "webp", "heic", "bmp", "tif", "tiff", "svg", "psd"],
        "video" => &["mp4", "mkv", "mov", "avi", "webm", "wmv", "m4v"],
        "sound" => &["mp3", "wav", "flac", "m4a", "ogg", "aac", "wma"],
        "zip" => &["zip", "rar", "7z", "tar", "gz"],
        "program" => &["exe", "msi", "msix", "appx"],
        _ => &[],
    }
}

struct Wanted { words: String, kind: String, since: Option<SystemTime> }
struct Match { path: PathBuf, closeness: u8, is_folder: bool, bytes: u64, changed: SystemTime }

impl Wanted {
    fn answers(&self, path: PathBuf, about: &std::fs::Metadata) -> Option<Match> {
        let ending = path.extension().unwrap_or_default().to_string_lossy().to_lowercase();
        let is_kind = match self.kind.as_str() { "" => true, "folder" => about.is_dir(), kind => about.is_file() && endings(kind).contains(&ending.as_str()) };
        let changed = about.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        let closeness = closeness(&path.file_name()?.to_string_lossy(), &self.words)?;
        (is_kind && self.since.is_none_or(|since| changed >= since)).then(|| Match { path, closeness, is_folder: about.is_dir(), bytes: about.len(), changed })
    }
}

/// The nearest folders first, so that running out of time leaves out only the deepest. Links are not followed.
fn walk(start: PathBuf, wanted: &Wanted, places: &Places, until: Instant) -> (Vec<Match>, bool) {
    let (mut found, mut left) = (vec![], VecDeque::from([start]));
    while let Some(folder) = left.pop_front() {
        if Instant::now() > until { return (found, false) }
        for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
            let (Ok(kind), Ok(about), path) = (entry.file_type(), entry.metadata(), entry.path()) else { continue };
            // Cheap first: there are hundreds of thousands of files, and few answer. Those are checked in full below.
            if kind.is_symlink() || (kind.is_dir() && !places.is_open_by_name(&path)) { continue }
            let is_parts = FULL_OF_PARTS.contains(&entry.file_name().to_string_lossy().to_lowercase().as_str());
            if kind.is_dir() && !is_parts { left.push_back(path.clone()) }
            found.extend(wanted.answers(path, &about).filter(|one| places.is_open(&one.path)));
        }
    }
    (found, true)
}

fn search(wanted: &Wanted, places: &Places, starts: Vec<PathBuf>, is_biggest_first: bool) -> Value {
    let until = Instant::now() + LOOKS_FOR;
    let walked: Vec<_> = std::thread::scope(|scope| starts.into_iter().map(|start| scope.spawn(move || walk(start, wanted, places, until))).collect::<Vec<_>>().into_iter().filter_map(|one| one.join().ok()).collect());
    let is_whole = walked.iter().all(|(_, is_whole)| *is_whole);
    let mut seen = HashSet::new();
    let mut found: Vec<_> = walked.into_iter().flat_map(|(found, _)| found).filter(|one| seen.insert(one.path.clone())).collect();
    found.sort_by(|a, b| if is_biggest_first { b.bytes.cmp(&a.bytes) } else { a.closeness.cmp(&b.closeness).then(b.changed.cmp(&a.changed)) });
    let total = found.len();
    let files: Vec<_> = found.into_iter().take(MOST_FOUND).map(|one| {
        let kb = one.bytes.div_ceil(1024);
        json!({ "path": places.spoken(&one.path), "is_folder": one.is_folder, "kb": if one.is_folder { Value::Null } else { kb.into() }, "changed": local_time(one.changed) })
    }).collect();
    json!({ "found": files, "how_many": total, "looked_everywhere": is_whole })
}

pub fn find(input: &Value, places: Places) -> Result<Prepared, String> {
    let days = input["days"].as_u64();
    let wanted = Wanted { words: text(input, "words").into(), kind: text(input, "kind").into(), since: days.and_then(|days| SystemTime::now().checked_sub(A_DAY * days as u32)) };
    let folder = Some(text(input, "folder")).filter(|folder| !folder.is_empty()).map(|folder| places.existing(folder)).transpose()?;
    if folder.as_deref().is_some_and(Path::is_file) { return Err("folder has to be a folder".into()) }
    if folder.is_none() && wanted.words.is_empty() && wanted.kind.is_empty() && days.is_none() { return Err("say at least one of words, kind, folder or days".into()) }
    let starts = folder.map_or_else(|| places.known_folders().chain(&places.drives).cloned().collect(), |folder| vec![folder]);
    let is_biggest_first = text(input, "order") == "biggest";
    Ok(Prepared::new(Value::Null, move |_| Ok(Done::telling(search(&wanted, &places, starts, is_biggest_first)))))
}

#[cfg(test)]
mod tests {
    use super::super::places::tests::Computer;
    use super::*;
    use crate::rick::minds::Stop;

    fn names(computer: &Computer, input: Value) -> Vec<String> {
        let result = (find(&input, Places::under(&computer.home()).unwrap()).unwrap().act)(&Stop::default()).unwrap().result;
        result["found"].as_array().unwrap().iter().map(|one| one["path"].as_str().unwrap().into()).collect()
    }

    #[test]
    fn files_are_found_by_name_kind_and_folder() {
        let computer = Computer::new("search");
        for (file, text) in [("Documents/Relatório Março.pdf", "1"), ("Downloads/deep/er/relatorio.docx", "12345"), ("Downloads/foto.png", "123"), ("relatorio solto.txt", "")] { computer.put(file, text); }
        assert_eq!(names(&computer, json!({ "words": "RELATÓRIO marco" })), ["Documents/Relatório Março.pdf"]);
        assert_eq!(names(&computer, json!({ "words": "relatorio" })).len(), 3);
        assert_eq!(names(&computer, json!({ "kind": "picture" })), ["Downloads/foto.png"]);
        assert_eq!(names(&computer, json!({ "folder": "Downloads", "order": "biggest" }))[..2].iter().filter(|name| name.contains('.')).count(), 2);
        assert_eq!(names(&computer, json!({ "kind": "folder", "words": "deep" })), ["Downloads/deep"]);
    }

    #[test]
    fn old_files_are_left_out_when_days_are_given() {
        let computer = Computer::new("search-days");
        let old = computer.put("Downloads/old.pdf", "x");
        computer.put("Downloads/new.pdf", "x");
        std::fs::File::options().write(true).open(old).unwrap().set_modified(SystemTime::now() - A_DAY * 10).unwrap();
        assert_eq!(names(&computer, json!({ "days": 2, "kind": "pdf" })), ["Downloads/new.pdf"]);
    }

    #[test]
    fn closed_places_do_not_show_up() {
        let computer = Computer::new("search-closed");
        for file in [".ssh/x-file.txt", "AppData/Roaming/x-file.txt", "Documents/x-file senha.txt", "Documents/x-file.env", "Documents/site/.git/x-file.txt", "Documents/node_modules/a/x-file.txt"] { computer.put(file, "x"); }
        assert!(names(&computer, json!({ "words": "x-file" })).is_empty());
        assert!(find(&json!({ "folder": "Home/.ssh" }), Places::under(&computer.home()).unwrap()).is_err());
        assert!(find(&json!({}), Places::under(&computer.home()).unwrap()).is_err());
    }

    /// How long the whole computer takes. Only numbers are printed: `cargo test this_computer -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn the_whole_of_this_computer_is_searched_in_time() {
        for input in [json!({ "words": "relatorio" }), json!({ "kind": "pdf", "days": 30 }), json!({ "folder": "Downloads" })] {
            let started = Instant::now();
            let result = (find(&input, Places::here().unwrap()).unwrap().act)(&Stop::default()).unwrap().result;
            println!("{input}: {} found in {:?}, everywhere: {}", result["how_many"], started.elapsed(), result["looked_everywhere"]);
            assert!(started.elapsed() < LOOKS_FOR * 2);
        }
    }
}
