//! What Rick does to the computer itself: files, programs, windows and power. Each action is worked out and checked
//! before the user is asked, so what they read is what is done. If it changed meanwhile, nothing happens.
//!
//! A new one is a function that returns a `Prepared`, a line in `PREPARERS`, one in `catalog.rs` and its text in
//! `computer-actions.js`.

mod browsers;
mod desktop_links;
mod documents;
mod file_change;
mod file_orders;
mod file_search;
mod found_files;
mod installed_programs;
mod known_sites;
pub mod open_windows;
mod other_names;
mod places;
mod plain_words;
mod power;
mod programs;
mod recycle_bin;
mod script_run;
mod secrets;
mod shell_move;
mod site_searches;
mod sites;
mod store_games;
pub mod undo;

pub use file_search::KINDS;
pub use documents::{too_long, MOST_IN_A_FILE_HERE};
pub use plain_words::plain;
pub use programs::{is_almost, is_program, surely as sure_program};
pub use known_sites::host_of;
pub use open_windows::{front_window, FrontWindow};
pub use plain_words::{same_name, words};
pub use sites::{sure_search, sure_site, tells_only_what_was_said};
pub use secrets::{has_secret, tells_a_secret};

use super::minds::Stop;
use places::Places;
use serde_json::Value;

type Undo = Box<dyn FnOnce() -> Result<(), String> + Send>;
type Act = Box<dyn FnOnce(&Stop) -> Result<Done, String> + Send>;

/// `facts` is what the page shows of it: names, folders and sizes. The words around them are of the page.
pub struct Prepared { pub facts: Value, pub act: Act }
/// `result` is told to the AI.
pub struct Done { pub result: Value, pub undo: Option<Undo> }

impl Prepared {
    pub fn new(facts: Value, act: impl FnOnce(&Stop) -> Result<Done, String> + Send + 'static) -> Self {
        Prepared { facts, act: Box::new(act) }
    }
}
impl Done {
    pub fn plainly() -> Self { Done::telling("done".into()) }
    pub fn telling(result: Value) -> Self { Done { result, undo: None } }
    fn with_undo(mut self, undo: impl FnOnce() -> Result<(), String> + Send + 'static) -> Self {
        self.undo = Some(Box::new(undo));
        self
    }
}

type Prepare = fn(&Value, Places) -> Result<Prepared, String>;
const PREPARERS: &[(&str, Prepare)] = &[
    ("files.find", file_search::find),
    ("file.open", file_orders::open),
    ("file.read", documents::read),
    ("file.create", documents::create),
    ("file.change", file_change::change),
    ("script.run", script_run::run),
    ("folder.create", file_orders::create_folder),
    ("file.move", file_orders::relocate),
    ("file.copy", file_orders::copy),
    ("file.rename", file_orders::rename),
    ("file.delete", file_orders::delete),
    ("site.open", sites::open),
    ("program.open", programs::open),
    ("windows.list", open_windows::list),
    ("program.show", open_windows::show),
    ("program.minimize", open_windows::minimize),
    ("program.close", open_windows::close),
    ("computer.sleep", power::sleep),
    ("computer.restart", power::restart),
    ("computer.shutdown", power::shut_down),
];

/// None for what the page does. `may_script`: the mode without limits is on. `is_here`: the AI runs on this computer.
pub fn prepare(name: &str, input: &Value, may_script: bool, is_here: bool) -> Option<Result<Prepared, String>> {
    let (_, usual) = PREPARERS.iter().find(|(known, _)| *known == name)?;
    let prepare = if is_here && name == "file.read" { documents::read_here } else { *usual };
    Some(Places::here().and_then(|places| prepare(input, places.with_scripts(may_script))))
}

fn text<'a>(input: &'a Value, field: &str) -> &'a str {
    input[field].as_str().unwrap_or_default()
}
fn texts(input: &Value, field: &str) -> Vec<String> {
    input[field].as_array().into_iter().flatten().filter_map(|one| one.as_str().map(String::from)).collect()
}

/// While trying the island in a folder that stands for the user's, the computer is not really turned off.
fn is_rehearsal() -> bool {
    cfg!(debug_assertions) && std::env::var_os("ISLAND_TEST_HOME").is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rick::catalog::ACTIONS;

    #[test]
    fn everything_done_here_is_in_the_catalog() {
        for (name, _) in PREPARERS { assert!(ACTIONS.iter().any(|action| action.name == *name), "{name}") }
        assert!(prepare("volume.set", &Value::Null, true, false).is_none());
    }
}
