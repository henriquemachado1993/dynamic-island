//! Leaves in a model only the words of Portuguese and English. Two thirds of these models are a table with the words of
//! a hundred languages, and all of it would stay in memory. It is done here, after the download, so the model comes from
//! who publishes it. The file that comes is always the same, so a recipe says which pieces of it go to the new one, and
//! what comes out is checked too.

use serde_json::{Map, Value};
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

#[derive(serde::Deserialize)]
struct Made { name: String, from: String, bytes: usize }
#[derive(serde::Deserialize)]
struct Contents { kept: usize, makes: Vec<Made> }
/// `kept`: the numbers of the words that stay, in order. The place of each one there is its new number.
struct Recipe { kept: Vec<u64>, makes: Vec<(Made, Vec<Step>)> }
/// Written as they are, copied from the old file, or only the rows of the table that stay.
#[derive(Debug, PartialEq)]
enum Step { Write(Vec<u8>), Copy { from: u64, many: u64 }, Rows { from: u64, each: usize } }

/// Seven bits in each byte, and the eighth says that there is more.
struct Numbers<'a>(&'a [u8]);
impl Numbers<'_> {
    fn next(&mut self) -> Option<u64> {
        let mut number = 0;
        for shift in (0..63).step_by(7) {
            let (byte, rest) = self.0.split_first()?;
            self.0 = rest;
            number |= u64::from(byte & 0x7F) << shift;
            if byte & 0x80 == 0 { return Some(number) }
        }
        None
    }
}
fn steps_in(bytes: &[u8]) -> Option<Vec<Step>> {
    let (mut numbers, mut steps) = (Numbers(bytes), vec![]);
    while !numbers.0.is_empty() {
        steps.push(match numbers.next()? {
            0 => { let (own, rest) = { let many = numbers.next()? as usize; numbers.0.split_at_checked(many)? }; numbers.0 = rest; Step::Write(own.to_vec()) }
            1 => Step::Copy { from: numbers.next()?, many: numbers.next()? },
            2 => Step::Rows { from: numbers.next()?, each: numbers.next()? as usize },
            _ => return None,
        });
    }
    Some(steps)
}
impl Recipe {
    fn read(file: &[u8]) -> Option<Self> {
        let end = file.iter().position(|byte| *byte == b'\n')?;
        let Contents { kept, makes } = serde_json::from_slice(&file[..end]).ok()?;
        let (words, mut rest) = file[end + 1..].split_at_checked(kept)?;
        let (mut numbers, mut last, mut kept) = (Numbers(words), 0, vec![]);
        while !numbers.0.is_empty() { last += numbers.next()?; kept.push(last) }
        let makes = makes.into_iter().map(|made| { let (own, others) = rest.split_at_checked(made.bytes)?; rest = others; Some((made, steps_in(own)?)) }).collect::<Option<_>>()?;
        Some(Recipe { kept, makes })
    }
}

fn follow(steps: &[Step], kept: &[u64], old: &mut (impl Read + Seek), new: &mut impl Write) -> std::io::Result<()> {
    for step in steps {
        match step {
            Step::Write(own) => new.write_all(own)?,
            Step::Copy { from, many } => { old.seek(SeekFrom::Start(*from))?; if std::io::copy(&mut old.by_ref().take(*many), new)? != *many { return Err(std::io::ErrorKind::UnexpectedEof.into()) } }
            Step::Rows { from, each } => {
                let mut row = vec![0; *each];
                for word in kept { old.seek(SeekFrom::Start(from + word * *each as u64))?; old.read_exact(&mut row)?; new.write_all(&row)? }
            }
        }
    }
    Ok(())
}

/// The list of words, with the new number of each one.
fn cut_words(all: &mut Value, kept: &[u64]) -> Option<()> {
    let places: HashMap<u64, u64> = kept.iter().enumerate().map(|(place, word)| (*word, place as u64)).collect();
    let place_of = |number: &Value| number.as_u64().and_then(|number| places.get(&number)).copied();
    let words = all.get_mut("model")?.as_object_mut()?;
    match words.get_mut("vocab")? {
        // One word after the other: its number is its place.
        Value::Array(list) => { let mut number = 0; list.retain(|_| { number += 1; places.contains_key(&(number - 1)) }) }
        Value::Object(named) => {
            let mut stay: Vec<(u64, String)> = named.iter().filter_map(|(word, number)| Some((place_of(number)?, word.clone()))).collect();
            stay.sort_unstable();
            *named = stay.into_iter().map(|(place, word)| (word, place.into())).collect::<Map<_, _>>();
        }
        _ => return None,
    }
    if let Some(unknown) = words.get_mut("unk_id").filter(|unknown| unknown.is_u64()) { *unknown = place_of(unknown)?.into() }
    // Two pieces become one only when all three stay.
    if let Some(Value::Array(mut joins)) = words.remove("merges") {
        let named = words.get("vocab")?.as_object()?;
        joins.retain(|join| matches!((join[0].as_str(), join[1].as_str()), (Some(one), Some(other)) if named.contains_key(one) && named.contains_key(other) && named.contains_key(&format!("{one}{other}"))));
        words.insert("merges".into(), joins.into());
    }
    let added = all.get_mut("added_tokens")?.as_array_mut()?;
    added.retain_mut(|word| place_of(&word["id"]).map(|place| word["id"] = place.into()).is_some());
    renumber(all.get_mut("post_processor")?, &place_of);
    Some(())
}
/// The marks of beginning and end are told by number, at any depth.
fn renumber(part: &mut Value, place_of: &impl Fn(&Value) -> Option<u64>) {
    match part {
        Value::Object(fields) => for (name, field) in fields {
            match field { Value::Array(numbers) if name == "ids" => for number in numbers { if let Some(place) = place_of(number) { *number = place.into() } }, field => renumber(field, place_of) }
        },
        Value::Array(list) => for one in list { renumber(one, place_of) },
        _ => {}
    }
}

/// From the files of `whole` to those of `folder`.
pub fn cut(recipe: &[u8], whole: &Path, folder: &Path) -> Result<(), String> {
    let plainly = |error: std::io::Error| error.to_string();
    let Recipe { kept, makes } = Recipe::read(recipe).ok_or("the recipe is broken")?;
    for (Made { name, from, .. }, steps) in &makes {
        let mut new = BufWriter::with_capacity(1 << 20, File::create(folder.join(name)).map_err(plainly)?);
        follow(steps, &kept, &mut File::open(whole.join(from)).map_err(plainly)?, &mut new).and_then(|()| new.flush()).map_err(plainly)?;
    }
    let mut words: Value = serde_json::from_slice(&std::fs::read(whole.join("tokenizer.json")).map_err(plainly)?).map_err(|error| error.to_string())?;
    cut_words(&mut words, &kept).ok_or("the list of words is not the one that was expected")?;
    std::fs::write(folder.join("tokenizer.json"), words.to_string()).map_err(plainly)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Cursor;

    #[test]
    fn the_new_file_has_only_the_rows_that_stay() {
        // "new", four letters from the second on, and rows of two from the sixth on.
        let steps = steps_in(&[0, 3, b'n', b'e', b'w', 1, 1, 4, 2, 5, 2]).unwrap();
        assert_eq!(steps[1], Step::Copy { from: 1, many: 4 });
        let mut new = vec![];
        follow(&steps, &[0, 2], &mut Cursor::new(b"abcdeAABBCC"), &mut new).unwrap();
        assert_eq!(new, b"newbcdeAACC");
        assert!(follow(&steps, &[9], &mut Cursor::new(b"abcdeAABBCC"), &mut vec![]).is_err(), "a file cut short is not taken");
        assert!(steps_in(&[7]).is_none() && steps_in(&[0, 9, 1]).is_none());
    }

    #[test]
    fn the_words_that_stay_get_new_numbers() {
        let mut list = json!({ "added_tokens": [{ "id": 0 }, { "id": 1 }], "post_processor": { "special": { "ids": [2] } }, "model": { "unk_id": 2, "vocab": [["a", 0.0], ["b", 0.0], ["c", 0.0]] } });
        cut_words(&mut list, &[0, 2]).unwrap();
        assert_eq!(list, json!({ "added_tokens": [{ "id": 0 }], "post_processor": { "special": { "ids": [1] } }, "model": { "unk_id": 1, "vocab": [["a", 0.0], ["c", 0.0]] } }));
        let mut named = json!({ "added_tokens": [], "post_processor": {}, "model": { "vocab": { "ab": 3, "a": 0, "b": 1, "x": 2, "bx": 4 }, "merges": [["a", "b"], ["b", "x"]] } });
        cut_words(&mut named, &[0, 1, 3]).unwrap();
        assert_eq!(named["model"], json!({ "vocab": { "a": 0, "b": 1, "ab": 2 }, "merges": [["a", "b"]] }));
    }

    #[test]
    fn the_recipes_of_the_island_are_whole() {
        for model in super::super::MODELS { assert!(Recipe::read(model.recipe).is_some_and(|recipe| recipe.kept.len() > 10_000 && recipe.kept.is_sorted()), "{}", model.id) }
    }
}
