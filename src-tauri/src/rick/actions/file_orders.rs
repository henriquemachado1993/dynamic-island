//! Opening, moving, copying, renaming and recycling files and folders.

use super::found_files::{still_the_same, Seen};
use super::places::{check_name, is_runnable, Places, NOT_ALLOWED};
use super::recycle_bin::bring_back;
use super::shell_move::{perform, Moved, Outcome, Step};
use super::{text, texts, Done, Prepared};
use crate::rick::minds::Stop;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

const RUNS: &str = "it is a program, a script or an installer, and those you never open, move or change. Tell the user";
const TAKEN: &str = "something with that name is already there, and nothing is ever written over";

pub fn open(input: &Value, places: Places) -> Result<Prepared, String> {
    let path = places.existing(text(input, "path"))?;
    let seen = Seen::look_at_name(&path);
    if !seen.is_folder && is_runnable(&path) { return Err(RUNS.into()) }
    Ok(Prepared::new(json!({ "items": [seen.facts(&places)] }), move |_| {
        crate::shell::open_path(path.to_string_lossy().into_owned());
        Ok(Done::plainly())
    }))
}

/// Folders on the way to `folder` that do not exist yet, the outermost first.
pub fn missing_folders(folder: &Path) -> Vec<PathBuf> {
    let mut missing: Vec<_> = folder.ancestors().take_while(|part| !part.exists()).map(PathBuf::from).collect();
    missing.reverse();
    missing
}
/// Only empty ones go: what was put inside meanwhile stays.
pub fn remove_empty(folders: &[PathBuf]) {
    for folder in folders.iter().rev() { let _ = std::fs::remove_dir(folder); }
}
pub fn make_folders(folders: &[PathBuf]) -> Result<(), String> {
    folders.iter().try_for_each(std::fs::create_dir).map_err(|error| { remove_empty(folders); format!("the folder could not be made: {error}") })
}

pub fn create_folder(input: &Value, places: Places) -> Result<Prepared, String> {
    let folder = places.wished(text(input, "path"))?;
    let made = missing_folders(&folder);
    if made.is_empty() { return Err("it already exists".into()) }
    let spoken = places.spoken(&folder);
    Ok(Prepared::new(json!({ "to": spoken }), move |_| {
        make_folders(&made)?;
        Ok(Done::telling(json!({ "folder": spoken })).with_undo(move || {
            remove_empty(&made);
            if made.last().is_some_and(|folder| folder.exists()) { Err("there is something in the folder now, so it stays".into()) } else { Ok(()) }
        }))
    }))
}

/// "a.pdf", or "a (2).pdf" when that is taken there or by another of the same order.
fn free_name(folder: &Path, name: &str, taken: &[String]) -> String {
    let is_free = |name: &str| !folder.join(name).exists() && !taken.iter().any(|other| other.eq_ignore_ascii_case(name));
    let (stem, end) = match name.rfind('.') { Some(at) if at > 0 => name.split_at(at), _ => (name, "") };
    std::iter::once(name.to_string()).chain((2..).map(|n| format!("{stem} ({n}){end}"))).find(|name| is_free(name)).unwrap_or_default()
}

/// Everything in the order, each once, and nothing that is inside another of them.
fn chosen(input: &Value, find: impl Fn(&str) -> Result<PathBuf, String>) -> Result<Vec<Seen>, String> {
    let mut paths = texts(input, "paths").iter().map(|spoken| find(spoken).map_err(|why| format!("{spoken}: {why}"))).collect::<Result<Vec<_>, _>>()?;
    paths.sort();
    paths.dedup();
    if paths.iter().any(|path| paths.iter().any(|other| other != path && path.starts_with(other))) { return Err("one of them is inside another: ask only for the folder".into()) }
    paths.iter().map(|path| Seen::look(path)).collect()
}

/// What could not go says so, and what already went is told as well.
fn told(outcome: &Outcome, places: &Places) -> Result<Value, String> {
    let went: Vec<_> = outcome.moved.iter().map(|one| places.spoken(&one.to)).collect();
    match &outcome.trouble {
        Some(trouble) if went.is_empty() => Err(trouble.clone()),
        Some(trouble) => Ok(json!({ "now_at": went, "error_in_the_others": trouble })),
        None => Ok(json!({ "now_at": went })),
    }
}
fn move_back(moved: Vec<Moved>) -> Result<(), String> {
    if moved.iter().any(|one| one.from.exists()) { return Err(TAKEN.into()) }
    let steps = moved.iter().filter_map(|one| Some(Step::Move { from: one.to.clone(), folder: one.from.parent()?.into(), name: one.from.file_name()?.to_string_lossy().into_owned() })).collect();
    perform(steps, &Stop::default()).trouble.map_or(Ok(()), Err)
}
/// Copies go to the bin, unless they were changed: then they are work of the user.
pub fn recycle_unchanged(made: Vec<Seen>) -> Result<(), String> {
    still_the_same(&made).map_err(|_| "it was changed since, so it stays".to_string())?;
    perform(made.into_iter().map(|one| Step::Recycle { from: one.path }).collect(), &Stop::default()).trouble.map_or(Ok(()), Err)
}

fn send(input: &Value, places: Places, is_copy: bool) -> Result<Prepared, String> {
    let seen = chosen(input, |spoken| if is_copy { places.copyable(spoken) } else { places.movable(spoken) })?;
    if seen.iter().any(|one| !one.is_folder && places.leaves_alone(&one.path)) { return Err(RUNS.into()) }
    let folder = places.wished(text(input, "folder"))?;
    if folder.is_file() { return Err("the destination is a file, not a folder".into()) }
    if seen.iter().any(|one| folder.starts_with(&one.path)) { return Err("a folder cannot go inside itself".into()) }
    if !is_copy && seen.iter().any(|one| one.path.parent() == Some(&folder)) { return Err("it is already in that folder".into()) }
    let mut names = vec![];
    for one in &seen { let name = free_name(&folder, &one.name(), &names); names.push(name) }
    // An open folder may have closed ones inside, such as those PowerShell runs by itself: the name taken there counts too.
    if names.iter().any(|name| !places.is_open(&folder.join(name))) { return Err(NOT_ALLOWED.into()) }
    let made = missing_folders(&folder);
    let facts = json!({ "items": seen.iter().map(|one| one.facts(&places)).collect::<Vec<_>>(), "to": places.spoken(&folder), "is_new": !made.is_empty() });
    Ok(Prepared::new(facts, move |stop| {
        still_the_same(&seen)?;
        make_folders(&made)?;
        let steps = seen.iter().zip(names).map(|(one, name)| { let (from, folder) = (one.path.clone(), folder.clone()); if is_copy { Step::Copy { from, folder, name } } else { Step::Move { from, folder, name } } }).collect();
        let outcome = perform(steps, stop);
        let result = told(&outcome, &places).inspect_err(|_| remove_empty(&made))?;
        let copies = if is_copy { outcome.moved.iter().map(|one| Seen::look(&one.to)).collect::<Result<_, _>>().unwrap_or_default() } else { vec![] };
        Ok(Done::telling(result).with_undo(move || {
            if is_copy { recycle_unchanged(copies)? } else { move_back(outcome.moved)? }
            remove_empty(&made);
            Ok(())
        }))
    }))
}
pub fn relocate(input: &Value, places: Places) -> Result<Prepared, String> { send(input, places, false) }
pub fn copy(input: &Value, places: Places) -> Result<Prepared, String> { send(input, places, true) }

/// The kind of a file does not change with its name, so a text becomes a script only in the mode without limits.
fn new_name(path: &Path, asked: &str, places: &Places) -> Result<String, String> {
    check_name(asked)?;
    let kind_of = |path: &Path| path.extension().map(|kind| kind.to_string_lossy().to_lowercase());
    let (Some(kind), false) = (kind_of(path), path.is_dir()) else { return Ok(asked.into()) };
    let asked_kind = kind_of(Path::new(asked)).unwrap_or_default();
    // A file made of plain text can change from one of these to another.
    let is_text = |name: &Path| places.may_write(name).is_ok();
    Ok(if asked_kind == kind || (is_text(path) && is_text(Path::new(asked))) { asked.into() } else { format!("{asked}.{kind}") })
}
pub fn rename(input: &Value, places: Places) -> Result<Prepared, String> {
    let path = places.movable(text(input, "path"))?;
    if path.is_file() && places.leaves_alone(&path) { return Err(RUNS.into()) }
    let name = new_name(&path, text(input, "name"), &places)?;
    let target = path.with_file_name(&name);
    if !places.is_open(&target) { return Err(NOT_ALLOWED.into()) }
    // The same name with other capitals is the same file.
    if target.exists() && target.canonicalize().ok() != path.canonicalize().ok() { return Err(TAKEN.into()) }
    let (seen, folder) = (Seen::look(&path)?, path.parent().ok_or(NOT_ALLOWED)?.to_path_buf());
    let facts = json!({ "items": [seen.facts(&places)], "name": name });
    Ok(Prepared::new(facts, move |stop| {
        still_the_same(&[seen])?;
        let outcome = perform(vec![Step::Move { from: path, folder, name }], stop);
        Ok(Done::telling(told(&outcome, &places)?).with_undo(move || move_back(outcome.moved)))
    }))
}

pub fn delete(input: &Value, places: Places) -> Result<Prepared, String> {
    let seen = chosen(input, |spoken| places.movable(spoken))?;
    if seen.iter().any(|one| !one.is_counted) { return Err("one of these folders is too big to be checked first. The user can delete it by hand".into()) }
    let facts = json!({ "items": seen.iter().map(|one| one.facts(&places)).collect::<Vec<_>>() });
    Ok(Prepared::new(facts, move |stop| {
        still_the_same(&seen)?;
        let outcome = perform(seen.iter().map(|one| Step::Recycle { from: one.path.clone() }).collect(), stop);
        let result = match (&outcome.trouble, outcome.moved.len()) {
            (Some(trouble), 0) => return Err(trouble.clone()),
            (Some(trouble), some) => json!({ "in_the_recycle_bin": some, "error_in_the_others": trouble }),
            (None, all) => json!({ "in_the_recycle_bin": all }),
        };
        Ok(Done::telling(result).with_undo(move || bring_back(&outcome.moved)))
    }))
}

#[cfg(test)]
mod tests {
    use super::super::found_files::CHANGED;
    use super::super::places::tests::Computer;
    use super::*;
    use std::fs::read_to_string;

    fn again(computer: &Computer) -> Places { Places::under(&computer.home()).unwrap() }
    fn run(prepared: Result<Prepared, String>) -> Result<Done, String> { (prepared?.act)(&Stop::default()) }
    fn has(computer: &Computer, path: &str) -> bool { computer.home().join(path).exists() }

    #[test]
    fn moving_makes_the_folder_keeps_both_names_and_can_be_undone() {
        let computer = Computer::new("move");
        for file in ["Downloads/a.pdf", "Desktop/a.pdf", "Downloads/trip/x.txt"] { computer.put(file, file); }
        let input = json!({ "paths": ["Downloads/a.pdf", "Desktop/a.pdf", "Downloads/trip"], "folder": "Documents/2026/contas" });
        let prepared = relocate(&input, again(&computer)).unwrap();
        assert_eq!((prepared.facts["to"].as_str(), prepared.facts["is_new"].as_bool(), prepared.facts["items"].as_array().unwrap().len()), (Some("Documents/2026/contas"), Some(true), 3));
        let done = run(Ok(prepared)).unwrap();
        for file in ["a.pdf", "a (2).pdf", "trip/x.txt"] { assert!(has(&computer, &format!("Documents/2026/contas/{file}")), "{file}") }
        assert!(!has(&computer, "Downloads/a.pdf") && !has(&computer, "Downloads/trip"));
        done.undo.unwrap()().unwrap();
        for file in ["Downloads/a.pdf", "Desktop/a.pdf", "Downloads/trip/x.txt"] { assert_eq!(read_to_string(computer.home().join(file)).unwrap(), file) }
        assert!(!has(&computer, "Documents/2026"));
    }

    #[test]
    fn a_copy_leaves_the_first_one_and_undo_keeps_what_was_changed() {
        let computer = Computer::new("copy");
        computer.put("Documents/a.txt", "one");
        let input = json!({ "paths": ["Documents/a.txt"], "folder": "Documents" });
        run(copy(&input, again(&computer))).unwrap().undo.unwrap()().unwrap();
        assert!(!has(&computer, "Documents/a (2).txt") && has(&computer, "Documents/a.txt"));
        let done = run(copy(&input, again(&computer))).unwrap();
        computer.put("Documents/a (2).txt", "worked on it");
        assert!(done.undo.unwrap()().is_err());
        assert!(has(&computer, "Documents/a (2).txt"));
    }

    #[test]
    fn nothing_becomes_a_folder_that_runs_by_itself() {
        let computer = Computer::new("move-closed");
        for file in ["Downloads/zip/PowerShell/profile.ps1", "Desktop/WindowsPowerShell/profile.ps1"] { computer.put(file, "x"); }
        for path in ["Downloads/zip/PowerShell", "Desktop/WindowsPowerShell"] {
            let input = json!({ "paths": [path], "folder": "Documents" });
            for places in [again(&computer), again(&computer).with_scripts(true)] { assert_eq!(relocate(&input, places).err().unwrap(), NOT_ALLOWED, "{path}") }
            assert_eq!(copy(&input, again(&computer)).err().unwrap(), NOT_ALLOWED, "{path}");
            assert!(relocate(&json!({ "paths": [path], "folder": "Documents/old" }), again(&computer)).is_ok(), "{path}");
        }
    }

    #[test]
    fn a_folder_with_closed_ones_inside_is_not_copied_whole() {
        let computer = Computer::new("copy-home");
        computer.put(".ssh/id_rsa", "x");
        for path in ["Home", "Downloads/.."] { assert!(copy(&json!({ "paths": [path], "folder": format!("{}/Users/Public/all", computer.root.display()) }), again(&computer)).is_err(), "{path}") }
        assert!(copy(&json!({ "paths": ["Documents"], "folder": "Desktop" }), again(&computer)).is_ok());
    }

    #[test]
    fn a_name_changes_without_changing_the_kind_of_the_file() {
        let computer = Computer::new("rename");
        for file in ["Documents/a.pdf", "Documents/b.pdf", "Documents/c.txt"] { computer.put(file, "x"); }
        let to = |path: &str, name: &str| rename(&json!({ "path": path, "name": name }), again(&computer));
        assert_eq!(to("Documents/a.pdf", "luz.exe").unwrap().facts["name"], "luz.exe.pdf");
        assert_eq!(to("Documents/a.pdf", "Nota v2.1").unwrap().facts["name"], "Nota v2.1.pdf");
        assert_eq!(to("Documents/c.txt", "c.md").unwrap().facts["name"], "c.md");
        for name in ["b.pdf", "../x.pdf", "con", ".env", "senhas"] { assert!(to("Documents/a.pdf", name).is_err(), "{name}") }
        let done = run(to("Documents/a.pdf", "A.pdf")).unwrap();
        assert_eq!(done.result, json!({ "now_at": ["Documents/A.pdf"] }));
        run(to("Documents/a.pdf", "luz")).unwrap().undo.unwrap()().unwrap();
        assert!(!has(&computer, "Documents/luz.pdf") && has(&computer, "Documents/a.pdf"));
    }

    #[test]
    fn without_limits_a_script_is_moved_and_renamed_but_never_opened() {
        let computer = Computer::new("scripts-moved");
        for file in ["Documents/a.py", "Documents/b.txt", "Documents/c.exe"] { computer.put(file, "x"); }
        let free = || again(&computer).with_scripts(true);
        assert!(relocate(&json!({ "paths": ["Documents/a.py"], "folder": "Desktop" }), again(&computer)).is_err());
        run(relocate(&json!({ "paths": ["Documents/a.py"], "folder": "Desktop" }), free())).unwrap();
        assert_eq!(rename(&json!({ "path": "Documents/b.txt", "name": "b.bat" }), again(&computer)).unwrap().facts["name"], "b.bat.txt");
        assert_eq!(rename(&json!({ "path": "Documents/b.txt", "name": "b.bat" }), free()).unwrap().facts["name"], "b.bat");
        assert!(open(&json!({ "path": "Desktop/a.py" }), free()).is_err());
        assert!(relocate(&json!({ "paths": ["Documents/c.exe"], "folder": "Desktop" }), free()).is_err());
    }

    #[test]
    fn deleting_shows_each_one_and_undo_brings_them_back() {
        let computer = Computer::new("delete");
        for file in ["Documents/a.txt", "Documents/trip/b.txt", "Documents/trip/c.txt"] { computer.put(file, "1234"); }
        let prepared = delete(&json!({ "paths": ["Documents/trip", "Documents/a.txt", "documents/A.TXT"] }), again(&computer)).unwrap();
        assert_eq!(prepared.facts["items"], json!([
            { "name": "a.txt", "folder": "Documents", "is_folder": false, "files": 1, "bytes": 4, "is_counted": true }, { "name": "trip", "folder": "Documents", "is_folder": true, "files": 2, "bytes": 8, "is_counted": true }]));
        let done = run(Ok(prepared)).unwrap();
        assert_eq!(done.result, json!({ "in_the_recycle_bin": 2 }));
        assert!(!has(&computer, "Documents/a.txt") && !has(&computer, "Documents/trip"));
        done.undo.unwrap()().unwrap();
        assert!(has(&computer, "Documents/a.txt") && has(&computer, "Documents/trip/c.txt"));
    }

    #[test]
    fn what_changed_after_the_question_is_not_deleted() {
        let computer = Computer::new("delete-late");
        computer.put("Documents/trip/b.txt", "x");
        let prepared = delete(&json!({ "paths": ["Documents/trip"] }), again(&computer)).unwrap();
        computer.put("Documents/trip/new.txt", "important");
        assert_eq!(run(Ok(prepared)).err().unwrap(), CHANGED);
        assert!(has(&computer, "Documents/trip/new.txt"));
    }

    #[test]
    fn programs_main_folders_and_closed_places_are_left_alone() {
        let computer = Computer::new("refuse");
        for file in ["Downloads/setup.exe", "Downloads/a.lnk", "Documents/ok.txt", ".ssh/id", "Documents/trip/x.txt"] { computer.put(file, "x"); }
        let refused = |given: Result<Prepared, String>, what: &str| assert!(given.is_err(), "{what}");
        for path in ["Downloads/setup.exe", "Downloads/a.lnk", "Home/.ssh", "C:/Windows/notepad.exe", "C:/Windows/System32"] {
            refused(open(&json!({ "path": path }), again(&computer)), path);
            refused(relocate(&json!({ "paths": [path], "folder": "Documents" }), again(&computer)), path);
            refused(copy(&json!({ "paths": [path], "folder": "Documents" }), again(&computer)), path);
            refused(rename(&json!({ "path": path, "name": "a.txt" }), again(&computer)), path);
        }
        for path in ["Downloads", "Home", "C:/", "C:/Users", "C:/Windows/win.ini", "Home/.ssh/id"] { refused(delete(&json!({ "paths": [path] }), again(&computer)), path) }
        for folder in ["Home/.ssh", "Home/AppData/Roaming", "C:/Windows/Temp", "Documents/PowerShell", "Documents/ok.txt", "Documents/trip/inside"] { refused(relocate(&json!({ "paths": ["Documents/trip"], "folder": folder }), again(&computer)), folder) }
        refused(delete(&json!({ "paths": ["Documents/trip", "Documents/trip/x.txt"] }), again(&computer)), "one inside another");
        assert!(delete(&json!({ "paths": ["Downloads/setup.exe"] }), again(&computer)).is_ok(), "an old installer can go to the bin");
        assert!(open(&json!({ "path": "Documents/ok.txt" }), again(&computer)).is_ok());
    }

    #[test]
    fn a_new_folder_goes_away_with_undo_only_while_empty() {
        let computer = Computer::new("folder");
        let make = || run(create_folder(&json!({ "path": "Desktop/fotos/praia" }), again(&computer))).unwrap();
        make().undo.unwrap()().unwrap();
        assert!(!has(&computer, "Desktop/fotos"));
        let done = make();
        computer.put("Desktop/fotos/praia/a.png", "x");
        assert!(done.undo.unwrap()().is_err());
        assert!(has(&computer, "Desktop/fotos/praia/a.png"));
        assert!(create_folder(&json!({ "path": "Desktop/fotos" }), again(&computer)).is_err());
    }
}
