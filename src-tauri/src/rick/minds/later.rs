//! The same AI, opened only when something is said to it: the one before was stopped in the middle of an answer.

use super::{maker, Fail, Mind, Stop};
use crate::rick::request::{rules, Choice};
use serde_json::Value;

pub struct Later { choice: Choice, mind: Option<Box<dyn Mind>> }
impl Later {
    pub fn new(choice: &Choice) -> Self { Later { choice: choice.clone(), mind: None } }
}
impl Mind for Later {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        if self.mind.is_none() { self.mind = Some((maker(&self.choice.id).ok_or(Fail::Missing)?.open)(&self.choice.model, &rules())?) }
        if stop.is_asked() { return Err(Fail::Stopped) }
        self.mind.as_mut().ok_or(Fail::Offline)?.say(text, stop)
    }
    fn keeps_its_place(&self) -> bool { self.mind.as_ref().is_none_or(|mind| mind.keeps_its_place()) }
}
