//! What a system already told in this conversation. With it, an id the AI made up goes no further, and the user reads what
//! an id stands for instead of a row of letters.

use serde_json::Value;
use std::collections::{HashMap, HashSet};

pub type Brief = Vec<(String, String)>;
/// `None`: two different records had the same id, so it says nothing.
#[derive(Default)]
pub struct Seen {
    records: HashMap<String, Option<Brief>>,
    /// Each number told as a value of its own. A piece of a date or of an amount is no id.
    numbers: HashSet<String>,
    text: String,
    /// What came without a form, where a number can only be looked for as a word.
    loose: String,
}

const MOST_TEXT: usize = 400_000;
const MOST_TOLD: usize = 3;
const LONGEST_TOLD: usize = 80;
/// What people know a record by comes first.
const TELLS_MOST: &[&str] = &["title", "name", "description", "summary", "subject", "label", "nome", "titulo", "descricao", "value", "amount", "price", "total", "valor", "date", "duedate", "start", "data"];

fn is_id(name: &str) -> bool { ["id", "_id", "uuid"].contains(&name.to_lowercase().as_str()) }
/// "task_id", "expenseId" and "task_ids" ask for an id too, and "paid" does not.
fn asks_for_id(name: &str) -> bool {
    let start = ["ids", "id", "uuids", "uuid"].iter().find(|end| name.to_lowercase().ends_with(*end)).map(|end| name.len() - end.len());
    start.is_some_and(|at| at == 0 || name.is_char_boundary(at) && (name[at..].starts_with(char::is_uppercase) || !name[..at].ends_with(char::is_alphanumeric)))
}
/// Whole, and not as a piece of something longer.
fn has_word(text: &str, word: &str) -> bool {
    text.match_indices(word).any(|(at, _)| !text[..at].ends_with(char::is_alphanumeric) && !text[at + word.len()..].starts_with(char::is_alphanumeric))
}
/// The oldest goes away when it is too much.
fn keep_last(kept: &mut String, text: &str) {
    kept.push_str(text);
    kept.push('\n');
    if kept.len() > MOST_TEXT { let mut at = kept.len() - MOST_TEXT; while !kept.is_char_boundary(at) { at += 1 } kept.drain(..at); }
}
fn as_text(value: &Value) -> Option<String> {
    match value { Value::String(text) if !text.trim().is_empty() => Some(text.trim().into()), Value::Number(number) => Some(number.to_string()), _ => None }
}
/// Numbers in a row are used by every kind of record.
fn is_only_a_number(id: &str) -> bool { id.bytes().all(|byte| byte.is_ascii_digit()) }

fn brief(record: &serde_json::Map<String, Value>) -> Brief {
    let mut told: Vec<_> = record.iter().filter(|(name, _)| !is_id(name) && !name.ends_with("Id") && !name.ends_with("_id")).filter_map(|(name, value)| Some((name.clone(), as_text(value).filter(|text| text.chars().count() <= LONGEST_TOLD)?))).collect();
    let rank = |name: &str| { let name = name.to_lowercase().replace('_', ""); TELLS_MOST.iter().position(|known| *known == name).unwrap_or(TELLS_MOST.len()) };
    told.sort_by_key(|(name, _)| rank(name));
    told.truncate(MOST_TOLD);
    told
}

impl Seen {
    pub fn take(&mut self, text: &str) {
        match serde_json::from_str::<Value>(text) { Ok(value) if value.is_object() || value.is_array() => self.walk(&value), _ => keep_last(&mut self.loose, text) }
        keep_last(&mut self.text, text);
    }
    fn walk(&mut self, value: &Value) {
        match value {
            Value::Array(items) => for item in items { self.walk(item) },
            Value::Object(record) => {
                if let Some(id) = record.iter().find(|(name, _)| is_id(name)).and_then(|(_, id)| as_text(id)) {
                    let told = Some(brief(record));
                    let is_doubtful = is_only_a_number(&id) && self.records.get(&id).is_some_and(|before| *before != told);
                    self.records.insert(id, if is_doubtful { None } else { told });
                }
                self.numbers.extend(record.keys().filter(|name| is_only_a_number(name)).cloned());
                for inside in record.values() { self.walk(inside) }
            }
            value => self.numbers.extend(as_text(value).filter(|text| is_only_a_number(text))),
        }
    }
    pub fn brief(&self, id: &str) -> Option<&Brief> { self.records.get(id)?.as_ref().filter(|brief| !brief.is_empty()) }
    fn knows(&self, id: &str) -> bool { self.records.contains_key(id) || if is_only_a_number(id) { self.numbers.contains(id) || has_word(&self.loose, id) } else { has_word(&self.text, id) } }

    /// The first id in what is given that came neither from the system nor from the user, who `said` something.
    pub fn made_up(&self, given: &Value, said: &str) -> Option<String> {
        match given {
            Value::Object(fields) => fields.iter().find_map(|(name, value)| if asks_for_id(name) && !value.is_object() { self.unknown(value, said) } else { self.made_up(value, said) }),
            Value::Array(items) => items.iter().find_map(|item| self.made_up(item, said)),
            _ => None,
        }
    }
    fn unknown(&self, value: &Value, said: &str) -> Option<String> {
        match value { Value::Array(items) => items.iter().find_map(|item| self.unknown(item, said)), value => as_text(value).filter(|id| !self.knows(id) && !has_word(said, id)) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_id_is_known_by_what_people_call_it() {
        let mut seen = Seen::default();
        seen.take(&json!({ "items": [{ "id": "a-1", "isPaid": true, "personId": "p-1", "value": 32, "color": "red", "description": "Lunch", "dueDate": "2026-12-24" }] }).to_string());
        assert_eq!(seen.brief("a-1").unwrap()[..], [("description".into(), "Lunch".into()), ("value".into(), "32".into()), ("dueDate".into(), "2026-12-24".into())]);
        seen.take(&json!({ "id": "a-1", "description": "Dinner" }).to_string());
        assert_eq!(seen.brief("a-1").unwrap()[0].1, "Dinner");
    }

    #[test]
    fn a_number_used_by_two_records_says_nothing() {
        let mut seen = Seen::default();
        seen.take(&json!([{ "id": 5, "name": "Rent" }]).to_string());
        assert!(seen.brief("5").is_some());
        seen.take(&json!([{ "id": 5, "name": "Ana" }]).to_string());
        assert!(seen.brief("5").is_none() && seen.made_up(&json!({ "id": 5 }), "").is_none());
    }

    #[test]
    fn a_made_up_id_is_found_wherever_it_is() {
        let mut seen = Seen::default();
        seen.take("| b-2 | Water |");
        assert_eq!(seen.made_up(&json!({ "id": "b-2", "note": "zzz" }), ""), None);
        for given in [json!({ "id": "x-9" }), json!({ "data": { "ids": ["b-2", "x-9"] } }), json!({ "task_id": "x-9" }), json!({ "expenseId": "x-9" }), json!({ "task_ids": ["x-9"] })] {
            assert_eq!(seen.made_up(&given, "").as_deref(), Some("x-9"), "{given}");
            assert_eq!(seen.made_up(&given, "move x-9 there"), None);
        }
        assert_eq!(seen.made_up(&json!({ "paid": "x-9", "idea": "x-9", "valid": "x-9" }), ""), None);
    }

    #[test]
    fn a_piece_of_a_date_is_not_an_id() {
        let mut seen = Seen::default();
        seen.take(&json!([{ "id": 7, "date": "2012-10-15", "project": "31" }]).to_string());
        let is_known = |seen: &Seen, id: Value| seen.made_up(&json!({ "id": id }), "").is_none();
        assert_eq!([json!(12), json!(10), json!(7), json!("31"), json!(3)].map(|id| is_known(&seen, id)), [false, false, true, true, false]);
        seen.take("| 44 | Rent |");
        assert!(is_known(&seen, json!(44)) && !is_known(&seen, json!(4)));
    }
}
