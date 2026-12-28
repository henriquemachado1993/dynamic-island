//! Opening a program by its name, as people say it, and never with anything written after it.

use super::installed_programs::{all, Program};
use super::open_windows::comes_to_front;
use super::places::Places;
use super::plain_words::{closeness, plain, words};
use super::{other_names, text, Done, Prepared};
use serde_json::{json, Value};

const MOST_NAMED: usize = 6;
const FEWEST_INITIALS: usize = 2;
/// The farthest that is still sure: a name that only has the letters somewhere in it is for the AI to look at.
const IS_SURE: u8 = 3;
const IS_THE_NAME: u8 = 1;

/// "cs2" and "cs" for Counter-Strike 2, "gow" for God of War Ragnarök.
fn has_initials(name: &[String], asked: &str) -> bool {
    let letters: String = name.iter().map(|word| if word.bytes().all(|byte| byte.is_ascii_digit()) { word.as_str() } else { word.char_indices().nth(1).map_or(word.as_str(), |(end, _)| &word[..end]) }).collect();
    name.len() >= FEWEST_INITIALS && asked.len() >= FEWEST_INITIALS && letters.starts_with(asked)
}
/// How well a program answers what was asked for: 0 is the name itself, 1 the same without its
/// marks, 2 how it starts, 3 some words or the initials of it, and 4 only letters somewhere in it.
fn likeness(name: &str, asked: &str) -> Option<u8> {
    let (named, wanted) = (words(name), words(asked));
    if wanted.is_empty() { return None }
    if plain(name) == plain(asked.trim()) { return Some(0) }
    let joined = wanted.concat();
    if named.concat() == joined { return Some(1) }
    // "gamersclub" for Gamers Club Anti-Cheat.
    if (1..named.len()).any(|many| named[..many].concat() == joined) { return Some(2) }
    if wanted.iter().all(|word| named.contains(word)) || has_initials(&named, &joined) { return Some(3) }
    closeness(name, asked).map(|_| 4)
}

/// The one with the name asked for. When there is a doubt the names go back to the AI, which asks the user.
pub fn closest<'a, T>(all: &'a [T], asked: &str, name_of: impl Fn(&T) -> &str) -> Result<&'a T, String> { Ok(nearest(all, asked, name_of)?.1) }
fn nearest<'a, T>(all: &'a [T], asked: &str, name_of: impl Fn(&T) -> &str) -> Result<(u8, &'a T), String> {
    let mut near: Vec<_> = all.iter().filter_map(|one| Some((likeness(name_of(one), asked)?, one))).collect();
    near.sort_by_key(|(likeness, one)| (*likeness, name_of(one).len()));
    let named = |some: Vec<&T>| some.into_iter().take(MOST_NAMED).map(|one| name_of(one).to_string()).collect::<Vec<_>>().join(", ");
    match near.as_slice() {
        [] => {
            let shares = |one: &&T| words(name_of(one)).iter().any(|word| words(asked).contains(word));
            let alike = named(all.iter().filter(shares).collect());
            Err(if alike.is_empty() { format!("nothing here is called '{asked}'") } else { format!("nothing here is called '{asked}'. There is: {alike}") })
        }
        [one] => Ok(*one),
        [first, second, ..] if first.0 < second.0 => Ok(*first),
        [(first, _), ..] => Err(format!("more than one has that name: {}. Ask the user which one", named(near.iter().filter(|(likeness, _)| likeness == first).map(|(_, one)| *one).collect()))),
    }
}
/// By the name asked for, and then by the others it may have.
fn called<'a>(programs: &'a [Program], asked: &str) -> Result<(u8, &'a Program), String> {
    let found = nearest(programs, asked, |program| &program.name);
    if found.as_ref().is_ok_and(|(likeness, _)| *likeness == 0) { return found }
    let same = words(&plain(asked)).join(" ");
    let other = other_names::of(&same).filter_map(|other| nearest(programs, other, |program| &program.name).ok()).min_by_key(|(likeness, _)| *likeness);
    match (found, other) {
        (Ok(found), Some(other)) if found.0 <= other.0 => Ok(found),
        (_, Some(other)) => Ok(other),
        (found, None) => found,
    }
}

fn prepared(program: Program) -> Prepared {
    Prepared::new(json!({ "name": program.name }), move |_| {
        if crate::shell::opens(&program.address) { Ok(Done::telling(json!({ "opened": program.name }))) } else { Err(format!("Windows could not open {}", program.name)) }
    })
}
/// What to do before telling the user that it did not work.
const ANOTHER_WAY: &str = "Before giving up, try another way by yourself, without asking: the site of it with site.open, when it has one, or files.find when it may be a file or a folder. If nothing works, tell the user what you tried";
/// How many letters have to change for one to become the other.
fn letters_apart(one: &str, other: &str) -> usize {
    let other: Vec<_> = other.chars().collect();
    let mut row: Vec<usize> = (0..=other.len()).collect();
    for (at, letter) in one.chars().enumerate() {
        let mut before = std::mem::replace(&mut row[0], at + 1);
        for (to, wanted) in other.iter().enumerate() {
            let changed = before + usize::from(letter != *wanted);
            before = row[to + 1];
            row[to + 1] = changed.min(before + 1).min(row[to] + 1);
        }
    }
    row[other.len()]
}
/// Whether it is what was asked for, as the ear may have written it: "discorde", "gamers clube".
pub fn is_almost(name: &str, asked: &str) -> bool {
    const LETTERS_FOR_EACH_SLIP: usize = 5;
    let (named, asked) = (words(name), words(asked).concat());
    let slips = asked.chars().count() / LETTERS_FOR_EACH_SLIP;
    slips > 0 && (1..=named.len()).any(|many| letters_apart(&named[..many].concat(), &asked) <= slips)
}
fn almost(programs: &[Program], asked: &str) -> Vec<String> {
    programs.iter().filter(|program| is_almost(&program.name, asked)).take(MOST_NAMED).map(|program| program.name.clone()).collect()
}
pub fn open(input: &Value, _: Places) -> Result<Prepared, String> {
    let (programs, asked) = (all(), text(input, "name"));
    called(&programs, asked).map(|(_, program)| prepared(program.clone())).map_err(|why| {
        let almost = almost(&programs, asked);
        if why.starts_with("more than one") { why } else if almost.is_empty() { format!("{why}. {ANOTHER_WAY}") } else { format!("{why}. It may be one of these, heard wrong: {}. {ANOTHER_WAY}", almost.join(", ")) }
    })
}
/// One already open comes to the front, instead of opening twice.
fn shown_or_opened(program: Program) -> Prepared {
    let Prepared { facts, act } = prepared(program.clone());
    Prepared::new(facts, move |stop| if comes_to_front(&program.name) { Ok(Done::telling(json!({ "shown": program.name }))) } else { act(stop) })
}

/// Whether one with this very name is installed.
pub fn is_program(asked: &str) -> bool { nearest(&all(), asked, |program| &program.name).is_ok_and(|(likeness, _)| likeness <= IS_THE_NAME) }
/// For who opens without an AI: only what leaves no doubt. `is_exact` is the whole name.
pub struct Sure { pub is_exact: bool, pub prepared: Prepared }
pub fn surely(asked: &str) -> Option<Sure> {
    let programs = all();
    let (likeness, program) = called(&programs, asked).ok()?;
    (likeness <= IS_SURE).then(|| Sure { is_exact: likeness <= IS_THE_NAME, prepared: shown_or_opened(program.clone()) })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_closest_name_wins_and_a_doubt_is_asked() {
        let all = ["Word", "WordPad", "Google Chrome", "Visual Studio Code", "Visual Studio 2022"].map(String::from);
        let find = |asked: &str| closest(&all, asked, |name| name).cloned();
        assert_eq!(find("word").unwrap(), "Word");
        assert_eq!(find("chrome").unwrap(), "Google Chrome");
        assert!(find("visual studio").unwrap_err().contains("more than one"));
        assert!(find("VS Code").unwrap_err().contains("Visual Studio Code"));
        assert!(find("photoshop").unwrap_err().ends_with("'photoshop'"));
        assert!(find("").is_err());
    }

    fn some() -> Vec<Program> {
        ["Steam", "Steam Support", "Counter-Strike 2", "God of War Ragnarök", "Gamers Club Anti-Cheat", "Discord", "Claude", "Notepad++", "Notepad", "Visual Studio Code", "Google Chrome", "Battlefield™ 6", "Portal 2", "WhatsApp Web"].map(|name| Program { name: name.into(), address: String::new() }).into()
    }

    #[test]
    fn a_program_is_found_as_people_say_it() {
        let all = some();
        for (asked, name) in [("counter strike", "Counter-Strike 2"), ("CS2", "Counter-Strike 2"), ("cs", "Counter-Strike 2"), ("cs 2", "Counter-Strike 2"), ("god of war", "God of War Ragnarök"), ("gow", "God of War Ragnarök"), ("gamersclub", "Gamers Club Anti-Cheat"), ("gamers club", "Gamers Club Anti-Cheat"), ("discord", "Discord"), ("claude desktop", "Claude"), ("steam", "Steam"), ("battlefield", "Battlefield™ 6"), ("bloco de notas", "Notepad"), ("VS Code", "Visual Studio Code"), ("zap", "WhatsApp Web")] {
            let (likeness, found) = called(&all, asked).unwrap();
            assert_eq!(found.name, name, "{asked}");
            assert!(likeness <= IS_SURE, "{asked}");
        }
    }

    #[test]
    fn letters_in_the_middle_of_a_name_are_not_sure() {
        let all = some();
        for asked in ["porta", "note", "code x", "relatorio"] { assert!(!called(&all, asked).is_ok_and(|(likeness, _)| likeness <= IS_SURE), "{asked}") }
    }

    #[test]
    fn a_name_heard_wrong_brings_the_one_it_may_be() {
        let all = some();
        for (asked, name) in [("discorde", "Discord"), ("Gamers Clube", "Gamers Club Anti-Cheat"), ("Conter Strike", "Counter-Strike 2")] { assert_eq!(almost(&all, asked), [name], "{asked}") }
        for asked in ["porta", "cs", "relatorio"] { assert!(!almost(&all, asked).iter().any(|name| name != "Portal 2"), "{asked}") }
    }

    #[test]
    fn a_command_is_not_a_program() {
        assert!(open(&json!({ "name": "cmd /c del" }), Places::here().unwrap()).is_err());
    }

    /// What this computer would open for each name of `RICK_OPENS`, without opening it:
    /// `RICK_OPENS="discord,gow" cargo test what_would_open -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn what_would_open_here() {
        let started = std::time::Instant::now();
        let programs = all();
        println!("{} programs in {:?}", programs.len(), started.elapsed());
        for asked in std::env::var("RICK_OPENS").unwrap_or_default().split(',') { println!("{asked} -> {:?}", called(&programs, asked)) }
    }
}
