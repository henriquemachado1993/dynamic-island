//! What a system already told in this conversation. With it, an id the AI made up goes no further, and the user reads what
//! an id stands for instead of a row of letters.

use serde_json::Value;
use std::collections::HashMap;

pub type Brief = Vec<(String, String)>;
/// `None`: two different records had the same id, so it says nothing.
#[derive(Default)]
pub struct Seen { records: HashMap<String, Option<Brief>>, text: String }

const MOST_TEXT: usize = 400_000;
const MOST_TOLD: usize = 3;
const LONGEST_TOLD: usize = 80;
/// What people know a record by comes first.
const TELLS_MOST: &[&str] = &["title", "name", "description", "summary", "subject", "label", "nome", "titulo", "descricao", "value", "amount", "price", "total", "valor", "date", "duedate", "start", "data"];

fn is_id(name: &str) -> bool { ["id", "_id", "uuid"].contains(&name.to_lowercase().as_str()) }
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
        if let Ok(value) = serde_json::from_str::<Value>(text) { self.walk(&value) }
        self.text.push_str(text);
        if self.text.len() > MOST_TEXT { let mut at = self.text.len() - MOST_TEXT; while !self.text.is_char_boundary(at) { at += 1 } self.text.drain(..at); }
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
                for inside in record.values() { self.walk(inside) }
            }
            _ => {}
        }
    }
    pub fn brief(&self, id: &str) -> Option<&Brief> { self.records.get(id)?.as_ref().filter(|brief| !brief.is_empty()) }
    fn knows(&self, id: &str) -> bool { self.records.contains_key(id) || self.text.contains(id) }

    /// The first id in what is given that never came from the system.
    pub fn made_up(&self, given: &Value) -> Option<String> {
        match given {
            Value::Object(fields) => fields.iter().find_map(|(name, value)| if is_id(name) || name.eq_ignore_ascii_case("ids") { self.unknown(value) } else { self.made_up(value) }),
            Value::Array(items) => items.iter().find_map(|item| self.made_up(item)),
            _ => None,
        }
    }
    fn unknown(&self, value: &Value) -> Option<String> {
        match value { Value::Array(items) => items.iter().find_map(|item| self.unknown(item)), value => as_text(value).filter(|id| !self.knows(id)) }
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
        assert!(seen.brief("5").is_none() && seen.made_up(&json!({ "id": 5 })).is_none());
    }

    #[test]
    fn a_made_up_id_is_found_wherever_it_is() {
        let mut seen = Seen::default();
        seen.take("| b-2 | Water |");
        assert_eq!(seen.made_up(&json!({ "id": "b-2", "note": "zzz" })), None);
        for given in [json!({ "id": "x-9" }), json!({ "data": { "ids": ["b-2", "x-9"] } })] { assert_eq!(seen.made_up(&given).as_deref(), Some("x-9")) }
    }
}
