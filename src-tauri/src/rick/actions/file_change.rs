//! Changing a piece of a text file. What it was goes to the Recycle Bin, so it can come back even after the island closes.

use super::documents::{HAS_SECRET, MOST_READ};
use super::file_orders::recycle_unchanged;
use super::found_files::{still_the_same, Seen};
use super::places::Places;
use super::recycle_bin::bring_back;
use super::secrets::has_secret;
use super::shell_move::{perform, Step};
use super::{text, Done, Prepared};
use crate::rick::minds::Stop;
use serde_json::{json, Value};
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

const OLD_FORM: &str = "it is not saved as UTF-8 text, so changing it could spoil the accents. Offer to write a new file instead";
const NOT_THERE: &str = "the text in 'old' is not in the file exactly as you wrote it, so nothing was changed. Read the file again and copy that piece as it is";

fn whole_of(path: &Path) -> Result<String, String> {
    let mut bytes = vec![];
    File::open(path).and_then(|file| file.take(MOST_READ + 1).read_to_end(&mut bytes)).map_err(|error| format!("it could not be read: {error}"))?;
    if bytes.len() as u64 > MOST_READ { return Err("it is too big to be changed".into()) }
    String::from_utf8(bytes).ok().filter(|whole| !whole.contains('\0')).ok_or(OLD_FORM.into())
}

/// The AI writes every line end as one letter, and the file may have two.
fn with_line_ends_of(whole: &str, piece: &str) -> String {
    let plain = piece.replace("\r\n", "\n");
    if whole.contains("\r\n") { plain.replace('\n', "\r\n") } else { plain }
}

fn changed(whole: &str, old: &str, new: &str) -> Result<String, String> {
    let (old, new) = (with_line_ends_of(whole, old), with_line_ends_of(whole, new));
    if old == new { return Err("'old' and 'new' are the same, so there is nothing to change".into()) }
    match whole.matches(&old).count() {
        0 => Err(NOT_THERE.into()),
        1 => Ok(whole.replacen(&old, &new, 1)),
        many => Err(format!("the text in 'old' is there {many} times. Give a longer piece, that is there only once")),
    }
}

/// Beside the file, so putting it in place is only a change of name.
fn written_beside(path: &Path, whole: &str) -> Result<PathBuf, String> {
    let beside = path.with_file_name(format!("{}.{}.new", path.file_name().unwrap_or_default().to_string_lossy(), std::process::id()));
    let written = OpenOptions::new().write(true).create_new(true).open(&beside).and_then(|mut file| file.write_all(whole.as_bytes()).and_then(|()| file.sync_all()));
    written.map(|()| beside.clone()).map_err(|error| { let _ = std::fs::remove_file(&beside); format!("it could not be written: {error}") })
}

fn put_in_place(path: &Path, whole: &str, stop: &Stop) -> Result<Done, String> {
    let beside = written_beside(path, whole)?;
    let gone = perform(vec![Step::Recycle { from: path.into() }], stop);
    if let Some(trouble) = gone.trouble { let _ = std::fs::remove_file(&beside); return Err(trouble) }
    // Windows would write over something that appeared there meanwhile.
    let placed = if path.exists() { Err("something else took its name".to_string()) } else { std::fs::rename(&beside, path).map_err(|error| error.to_string()) };
    if let Err(why) = placed {
        let _ = std::fs::remove_file(&beside);
        return Err(match bring_back(&gone.moved) { Ok(()) => format!("it could not be changed, and is as it was: {why}"), Err(_) => format!("it could not be changed: {why}. The file is in the Recycle Bin. Tell the user") });
    }
    let now = Seen::look(path)?;
    Ok(Done::telling("changed. What it was is in the Recycle Bin".into()).with_undo(move || { recycle_unchanged(vec![now])?; bring_back(&gone.moved) }))
}

pub fn change(input: &Value, places: Places) -> Result<Prepared, String> {
    let path = places.existing(text(input, "path"))?;
    if !path.is_file() { return Err("it is a folder".into()) }
    places.may_write(&path)?;
    let whole = whole_of(&path)?;
    if has_secret(&whole) { return Err(HAS_SECRET.into()) }
    let next = changed(&whole, text(input, "old"), text(input, "new"))?;
    let seen = Seen::look(&path)?;
    Ok(Prepared::new(json!({ "items": [seen.facts(&places)] }), move |stop| {
        still_the_same(&[seen])?;
        // The time of a change is not always enough to tell that there was one.
        if whole_of(&path)? != whole { return Err(super::found_files::CHANGED.into()) }
        put_in_place(&path, &next, stop)
    }))
}

#[cfg(test)]
mod tests {
    use super::super::places::tests::Computer;
    use super::*;

    fn ask(computer: &Computer, path: &str, old: &str, new: &str) -> Result<Prepared, String> { change(&json!({ "path": path, "old": old, "new": new }), Places::under(&computer.home()).unwrap()) }
    fn read(path: &Path) -> String { std::fs::read_to_string(path).unwrap() }

    #[test]
    fn only_the_piece_changes_and_undo_gives_back_the_same_file() {
        let computer = Computer::new("change");
        let was = "\u{feff}<h1>Olá</h1>\r\n<p>um</p>\r\n<p>dois</p>\r\n";
        let path = computer.put("Desktop/a.html", was);
        let done = (ask(&computer, "Desktop/a.html", "<p>um</p>\n<p>dois</p>", "<p>três</p>\n<p>é</p>").unwrap().act)(&Stop::default()).unwrap();
        assert_eq!(read(&path), "\u{feff}<h1>Olá</h1>\r\n<p>três</p>\r\n<p>é</p>\r\n");
        assert_eq!(std::fs::read_dir(path.parent().unwrap()).unwrap().count(), 1, "nothing is left beside it");
        done.undo.unwrap()().unwrap();
        assert_eq!(read(&path), was);
        (ask(&computer, "Desktop/a.html", "<p>dois</p>\n", "").unwrap().act)(&Stop::default()).unwrap();
        assert_eq!(read(&path), "\u{feff}<h1>Olá</h1>\r\n<p>um</p>\r\n");
    }

    #[test]
    fn what_is_not_there_once_changes_nothing() {
        let computer = Computer::new("change-refused");
        let path = computer.put("Documents/a.txt", "a b a");
        assert_eq!(ask(&computer, "Documents/a.txt", "c", "d").err().unwrap(), NOT_THERE);
        assert!(ask(&computer, "Documents/a.txt", "a", "d").err().unwrap().contains("2 times"));
        assert!(ask(&computer, "Documents/a.txt", "b", "b").is_err());
        assert_eq!(read(&path), "a b a");
    }

    #[test]
    fn a_change_or_an_undo_never_loses_what_someone_else_wrote() {
        let computer = Computer::new("change-late");
        let path = computer.put("Documents/a.txt", "a b");
        let late = ask(&computer, "Documents/a.txt", "b", "c").unwrap();
        std::fs::write(&path, "a b, and more").unwrap();
        assert!((late.act)(&Stop::default()).is_err());
        let done = (ask(&computer, "Documents/a.txt", "more", "less").unwrap().act)(&Stop::default()).unwrap();
        std::fs::write(&path, "work of the user").unwrap();
        assert!(done.undo.unwrap()().is_err());
        assert_eq!(read(&path), "work of the user");
    }

    #[test]
    fn what_is_not_plain_text_or_has_a_password_is_left_alone() {
        let computer = Computer::new("change-kinds");
        for (file, words) in [("Documents/a.docx", "a b"), ("Documents/a.js", "a b"), ("Documents/wifi.txt", "a b\nsenha: gato1234")] { computer.put(file, words); assert!(ask(&computer, file, "a b", "c").is_err(), "{file}") }
        std::fs::write(computer.put("Documents/old.txt", ""), [b'a', 0xe7, b'b']).unwrap();
        assert_eq!(ask(&computer, "Documents/old.txt", "a", "c").err().unwrap(), OLD_FORM);
    }
}
