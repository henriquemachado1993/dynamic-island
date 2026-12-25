//! The text of a file: reading it for the AI, which always looks for passwords first, and writing a new one.

use super::file_orders::{make_folders, missing_folders, recycle_unchanged, remove_empty};
use super::found_files::Seen;
use super::places::{Places, NOT_ALLOWED};
use super::secrets::has_secret;
use super::{text, Done, Prepared};
use serde_json::{json, Value};
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::path::Path;

pub const MOST_READ: u64 = 4_000_000;
/// About ten pages: more would fill the conversation, and a local model has less room.
const MOST_TOLD: usize = 12_000;
const MOST_TOLD_HERE: usize = 4000;
const NOT_TEXT: &str = "only plain text and Word documents can be read for now. Offer to open it instead";
pub const HAS_SECRET: &str = "it has what looks like a password, a key or a card number, so it is not read. Tell the user, without guessing what is in it";
/// What is only read or shown. What runs with a double click, as .js does on Windows, is not here.
pub const WRITABLE: &[&str] = &["txt", "md", "csv", "html", "htm", "css", "svg", "json", "xml", "yaml", "yml"];
/// In letters. A model of this computer has room for much less, with the rules and the conversation in the same place.
const MOST_IN_A_FILE: usize = 20_000;
pub const MOST_IN_A_FILE_HERE: usize = 4000;

/// Why a text does not go in one file. Told apart from a wrong answer, so the AI can explain it to the user.
pub fn too_long(text: &str, is_local: bool) -> Option<String> {
    let (letters, most) = (text.chars().count(), if is_local { MOST_IN_A_FILE_HERE } else { MOST_IN_A_FILE });
    (letters > most).then(|| format!("the text has {letters} letters and a file takes up to {most}. Write a shorter one if it still does what was asked, or use no action and tell the user it is too big"))
}

pub fn decoded(bytes: &[u8]) -> Option<String> {
    let wide = |read: fn([u8; 2]) -> u16| Some(String::from_utf16_lossy(&bytes[2..].chunks_exact(2).map(|pair| read([pair[0], pair[1]])).collect::<Vec<_>>()));
    match bytes {
        [0xff, 0xfe, ..] => return wide(u16::from_le_bytes),
        [0xfe, 0xff, ..] => return wide(u16::from_be_bytes),
        _ if bytes.contains(&0) => return None,
        _ => {}
    }
    match std::str::from_utf8(bytes) {
        Ok(text) => Some(text.trim_start_matches('\u{feff}').into()),
        // Cut in the middle of a letter, because the file is longer.
        Err(error) if error.error_len().is_none() => Some(String::from_utf8_lossy(&bytes[..error.valid_up_to()]).into_owned()),
        // How older programs write accents.
        Err(_) => Some(bytes.iter().map(|byte| *byte as char).collect()),
    }
}
/// The words of a page written in XML, one line for each paragraph.
fn without_marks(xml: &str) -> String {
    let mut words = String::new();
    for piece in xml.split('<') {
        let (mark, after) = piece.split_once('>').unwrap_or(("", piece));
        match mark { "/w:p" => words.push('\n'), "w:tab/" => words.push('\t'), "w:br/" => words.push('\n'), _ => {} }
        words.push_str(after);
    }
    for (code, letter) in [("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&apos;", "'"), ("&amp;", "&")] { words = words.replace(code, letter) }
    words
}
fn words_of(path: &Path) -> Option<String> {
    let mut bytes = vec![];
    if path.extension().is_some_and(|kind| kind.eq_ignore_ascii_case("docx")) {
        // The size inside a zip can lie, so what comes out is limited too.
        zip::ZipArchive::new(File::open(path).ok()?).ok()?.by_name("word/document.xml").ok()?.take(MOST_READ).read_to_end(&mut bytes).ok()?;
        return Some(without_marks(&String::from_utf8_lossy(&bytes)));
    }
    File::open(path).ok()?.take(MOST_READ).read_to_end(&mut bytes).ok()?;
    decoded(&bytes)
}

/// What is told is what was looked at here, even if the file changes while the user decides.
pub fn read(input: &Value, places: Places) -> Result<Prepared, String> { read_up_to(MOST_TOLD, input, places) }
/// For a model of this computer. It asks for the rest when it needs it.
pub fn read_here(input: &Value, places: Places) -> Result<Prepared, String> { read_up_to(MOST_TOLD_HERE, input, places) }
fn read_up_to(most: usize, input: &Value, places: Places) -> Result<Prepared, String> {
    let path = places.existing(text(input, "path"))?;
    if !path.is_file() { return Err("it is a folder: use files.find to see what is in it".into()) }
    let words = words_of(&path).ok_or(NOT_TEXT)?;
    if has_secret(&words) { return Err(HAS_SECRET.into()) }
    // One letter for the end of a line, as the AI writes it back when it changes a piece.
    let words = words.trim().replace("\r\n", "\n");
    let from = input["from"].as_u64().unwrap_or(0) as usize;
    let told: String = words.chars().skip(from).take(most).collect();
    let next = from + told.chars().count();
    let goes_on_from = (next < words.chars().count()).then_some(next);
    let facts = json!({ "items": [Seen::look(&path)?.facts(&places)] });
    Ok(Prepared::new(facts, move |_| Ok(Done::telling(json!({ "text": told, "goes_on_from": goes_on_from })))))
}

/// Without this mark at the start, the PowerShell of Windows reads accents wrongly.
fn as_saved(path: &Path, words: &str) -> String {
    let needs_mark = path.extension().is_some_and(|kind| kind.eq_ignore_ascii_case("ps1")) && !words.is_ascii() && !words.starts_with('\u{feff}');
    if needs_mark { format!("\u{feff}{words}") } else { words.into() }
}

pub fn create(input: &Value, places: Places) -> Result<Prepared, String> {
    let mut path = places.wished(text(input, "path"))?;
    if path.extension().is_none() { path.as_mut_os_string().push(".txt") }
    places.may_write(&path)?;
    if !places.is_open(&path) { return Err(NOT_ALLOWED.into()) }
    if path.exists() { return Err("a file with that name is already there, and nothing is ever written over. Use another name".into()) }
    let folder = path.parent().ok_or(NOT_ALLOWED)?.to_path_buf();
    let (made, spoken, words) = (missing_folders(&folder), places.spoken(&path), as_saved(&path, text(input, "text")));
    Ok(Prepared::new(json!({ "to": spoken, "bytes": words.len() }), move |_| {
        make_folders(&made)?;
        let written = OpenOptions::new().write(true).create_new(true).open(&path).and_then(|mut file| file.write_all(words.as_bytes()));
        if let Err(error) = written { remove_empty(&made); return Err(format!("it could not be written: {error}")) }
        let seen = Seen::look(&path)?;
        Ok(Done::telling(json!({ "file": spoken })).with_undo(move || { recycle_unchanged(vec![seen])?; remove_empty(&made); Ok(()) }))
    }))
}

#[cfg(test)]
mod tests {
    use super::super::places::tests::Computer;
    use super::*;
    use crate::rick::minds::Stop;
    use zip::write::SimpleFileOptions;

    fn again(computer: &Computer) -> Places { Places::under(&computer.home()).unwrap() }
    fn read_it(computer: &Computer, path: &str) -> Result<Value, String> { Ok((read(&json!({ "path": path }), again(computer))?.act)(&Stop::default())?.result) }

    #[test]
    fn text_is_read_however_it_was_saved() {
        let computer = Computer::new("read");
        let path = computer.put("Documents/a.txt", "");
        for bytes in ["ação".as_bytes().to_vec(), [&[0xef, 0xbb, 0xbf], "ação".as_bytes()].concat(), [vec![0xff, 0xfe], "ação".encode_utf16().flat_map(u16::to_le_bytes).collect()].concat(), vec![b'a', 0xe7, 0xe3, b'o']] {
            std::fs::write(&path, bytes).unwrap();
            assert_eq!(read_it(&computer, "Documents/a.txt").unwrap()["text"], "ação");
        }
        std::fs::write(&path, "é".repeat(MOST_TOLD + 5)).unwrap();
        assert_eq!(read_it(&computer, "Documents/a.txt").unwrap()["goes_on_from"], MOST_TOLD);
        let rest = (read(&json!({ "path": "Documents/a.txt", "from": MOST_TOLD }), again(&computer)).unwrap().act)(&Stop::default()).unwrap().result;
        assert_eq!(rest, json!({ "text": "ééééé", "goes_on_from": null }));
        let here = (read_here(&json!({ "path": "Documents/a.txt" }), again(&computer)).unwrap().act)(&Stop::default()).unwrap().result;
        assert_eq!(here["goes_on_from"], MOST_TOLD_HERE);
        std::fs::write(&path, [1, 0, 2, 0, 0]).unwrap();
        assert_eq!(read_it(&computer, "Documents/a.txt").unwrap_err(), NOT_TEXT);
    }

    #[test]
    fn a_word_document_is_read_by_its_paragraphs() {
        let computer = Computer::new("word");
        let path = computer.put("Documents/a.docx", "");
        let mut zip = zip::ZipWriter::new(File::create(path).unwrap());
        zip.start_file("word/document.xml", SimpleFileOptions::default()).unwrap();
        zip.write_all(b"<w:document><w:p><w:r><w:t>Rent &amp; light</w:t></w:r></w:p><w:p><w:t>due Friday</w:t></w:p></w:document>").unwrap();
        zip.finish().unwrap();
        assert_eq!(read_it(&computer, "Documents/a.docx").unwrap()["text"], "Rent & light\ndue Friday");
    }

    #[test]
    fn a_password_never_leaves_the_file() {
        let computer = Computer::new("secret");
        computer.put("Documents/wifi.txt", "rede: casa\nsenha: gato1234");
        computer.put("Documents/minhas senhas.txt", "nada");
        assert_eq!(read_it(&computer, "Documents/wifi.txt").unwrap_err(), HAS_SECRET);
        assert_eq!(read_it(&computer, "Documents/minhas senhas.txt").unwrap_err(), NOT_ALLOWED);
    }

    #[test]
    fn a_page_is_made_as_it_was_written() {
        let computer = Computer::new("page");
        let page = "<!doctype html>\n<title>Ação</title>\n<script>alert(\"oi\")</script>";
        for name in ["a.html", "a.HTM", "a.css", "a.svg", "a.json", "a.xml", "a.yaml"] {
            let prepared = create(&json!({ "path": format!("Desktop/{name}"), "text": page }), again(&computer)).unwrap();
            assert_eq!(prepared.facts["bytes"], page.len());
            (prepared.act)(&Stop::default()).unwrap();
            assert_eq!(std::fs::read_to_string(computer.home().join("Desktop").join(name)).unwrap(), page);
        }
    }

    #[test]
    fn a_script_is_written_only_without_limits_and_with_its_accents() {
        let computer = Computer::new("write-script");
        let make = |path: &str, may: bool| create(&json!({ "path": path, "text": "Write-Output 'ação'" }), again(&computer).with_scripts(may)).and_then(|one| (one.act)(&Stop::default()));
        assert!(make("Desktop/a.ps1", false).err().unwrap().contains("Unrestricted"));
        for name in ["a.ps1", "a.bat", "a.cmd", "a.py", "a.js"] { make(&format!("Desktop/{name}"), true).unwrap(); }
        assert!(std::fs::read_to_string(computer.home().join("Desktop/a.ps1")).unwrap().starts_with('\u{feff}'));
        assert!(!std::fs::read_to_string(computer.home().join("Desktop/a.py")).unwrap().starts_with('\u{feff}'));
        for name in ["Desktop/a.vbs", "Desktop/a.reg", "Desktop/a.lnk", "Desktop/a.exe", "Desktop/a.hta", "Documents/PowerShell/profile.ps1", "Home/AppData/Roaming/a.bat"] { assert!(make(name, true).is_err(), "{name}") }
    }

    #[test]
    fn a_text_too_long_says_how_much_fits() {
        assert_eq!(too_long(&"é".repeat(MOST_IN_A_FILE), false), None);
        assert!(too_long(&"é".repeat(MOST_IN_A_FILE + 1), false).unwrap().contains("20001 letters and a file takes up to 20000"));
        assert!(too_long(&"é".repeat(MOST_IN_A_FILE_HERE + 1), true).unwrap().contains("up to 4000"));
    }

    #[test]
    fn a_new_text_never_replaces_one_and_never_runs() {
        let computer = Computer::new("write");
        let make = |path: &str| create(&json!({ "path": path, "text": "oi" }), again(&computer)).and_then(|one| (one.act)(&Stop::default()));
        let done = make("Documents/listas/compras").unwrap();
        let path = computer.home().join("Documents/listas/compras.txt");
        assert_eq!((done.result["file"].as_str(), std::fs::read_to_string(&path).unwrap().as_str()), (Some("Documents/listas/compras.txt"), "oi"));
        assert!(make("Documents/listas/compras.txt").is_err());
        done.undo.unwrap()().unwrap();
        assert!(!computer.home().join("Documents/listas").exists());
        for path in ["Desktop/a.bat", "Desktop/a.js", "Desktop/a.html.js", "Desktop/a.hta", "Desktop/a.ps1", "Desktop/.env", "Desktop/a.txt.exe", "Home/AppData/a.txt", "C:/Windows/a.txt"] { assert!(make(path).is_err(), "{path}") }
    }
}
