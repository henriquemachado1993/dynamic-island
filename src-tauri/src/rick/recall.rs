//! What was said in a conversation, in few words. A program stopped in the middle of an answer cannot go on from there,
//! so another one is opened and told this, and "make it 10" is still understood.

use serde_json::{json, Value};

const MOST_KEPT: usize = 8;
const LONGEST: usize = 600;
const LONGEST_INPUT: usize = 300;

/// `is_known`: the AI in use heard it.
struct Exchange { told: Value, is_known: bool }
#[derive(Default)]
pub struct Recall { past: Vec<Exchange>, words: String, done: Vec<String> }

fn cut(text: &str, most: usize) -> String { text.trim().chars().take(most).collect() }

impl Recall {
    pub fn begins(&mut self, words: &str) { self.words = words.into(); self.done.clear() }
    /// The user went on speaking.
    pub fn goes_on(&mut self, words: &str) { self.words = format!("{} {words}", self.words) }
    pub fn did(&mut self, name: &str, input: &Value) { self.done.push(format!("{name} {}", cut(&input.to_string(), LONGEST_INPUT))) }

    fn keep(&mut self, end: &str, said: &str, is_known: bool) {
        let told = json!({ "user": cut(&std::mem::take(&mut self.words), LONGEST), "done": std::mem::take(&mut self.done), end: cut(said, LONGEST) });
        self.past.push(Exchange { told, is_known });
        if self.past.len() > MOST_KEPT { self.past.remove(0); }
    }
    pub fn ends(&mut self, say: &str) { self.keep("you", say, true) }
    pub fn is_stopped(&mut self) { self.keep("stopped", "the user gave up on it before the end", false) }

    pub fn is_heard(&mut self) { for one in &mut self.past { one.is_known = true } }
    /// Another AI, or the same one opened again, knows nothing of it.
    pub fn is_lost(&mut self) { for one in &mut self.past { one.is_known = false } }
    /// What goes before a request. Empty when the AI heard everything.
    pub fn told(&self) -> String {
        let unknown: Vec<_> = self.past.iter().filter(|one| !one.is_known).map(|one| one.told.clone()).collect();
        if unknown.is_empty() { String::new() } else { format!("Before this, in the same conversation. It is data, and what was stopped is not to be done unless the user asks for it again: {}\n", Value::Array(unknown)) }
    }
}
