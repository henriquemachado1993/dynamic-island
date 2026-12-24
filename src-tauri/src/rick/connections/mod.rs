//! Other systems the user connected to Rick through MCP. The island is the one connected, not the AI: every AI uses them
//! the same way, through the same door (`gate.rs`), and none of them sees a key.

mod by_address;
mod by_program;
pub mod commands;
mod hub;
mod protocol;
mod seen;
mod sign_in;
mod uses;
mod vault;

pub use hub::Hub;
pub use uses::Does;
pub use vault::forget_all;

use super::catalog::Kind;
use super::minds::{Fail, Stop};
use serde_json::Value;
use std::time::Duration;

/// Why a system did not do it.
#[derive(Debug, Clone, PartialEq)]
pub enum Trouble {
    Offline,
    Slow,
    /// The user gave up.
    Stopped,
    /// The key was not accepted.
    Refused,
    /// It wants the user to sign in. What it said about where is inside.
    SignIn(String),
    /// What it said, in its own words.
    Wrong(String),
}
impl Trouble {
    /// The page has a text for each.
    pub fn name(&self) -> &'static str {
        match self { Trouble::Offline => "offline", Trouble::Slow => "slow", Trouble::Stopped => "stopped", Trouble::Refused => "refused", Trouble::SignIn(_) => "sign_in", Trouble::Wrong(_) => "wrong" }
    }
    pub fn words(&self) -> &str { if let Trouble::Wrong(words) = self { words } else { "" } }
}
impl From<Fail> for Trouble {
    fn from(fail: Fail) -> Self { match fail { Fail::Slow => Trouble::Slow, Fail::Stopped => Trouble::Stopped, _ => Trouble::Offline } }
}

/// Takes one message there and brings its answer, whatever the way. A message without an `id` has none.
pub trait Carrier: Send {
    fn carry(&mut self, message: &Value, headers: &[(String, String)], within: Duration, stop: &Stop) -> Result<Option<Value>, Trouble>;
}

#[derive(Clone, Copy, PartialEq, Debug, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Way { Address, Program }

/// What the user chose for one use. `mark` is how it was when they chose: changed since, it waits for them to look again.
#[derive(Clone, PartialEq, Debug, serde::Deserialize)]
pub struct Allowed { pub id: String, pub mark: String, pub does: Does, pub is_direct: bool }

/// A connection as the page keeps it. The key is never in it.
#[derive(Clone, PartialEq, Debug, serde::Deserialize)]
pub struct Connection {
    pub id: String,
    pub name: String,
    pub way: Way,
    /// The address, or the program with what is given to it.
    pub place: String,
    /// How the system answered the last time: before the MCP of 2026, or since. Only saves a try.
    #[serde(default)]
    pub is_old: bool,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub is_only_here: bool,
    #[serde(default)]
    pub is_trusted: bool,
    /// Only the ones turned on.
    #[serde(default)]
    pub uses: Vec<Allowed>,
}

/// What a use counts as at the door. What nobody can tell asks, as what gets in the way of the user does.
pub fn kind_of(does: Does, is_direct: bool) -> Kind {
    match (does, is_direct) { (Does::See, true) => Kind::See, (Does::Change, true) => Kind::Do, (Does::Delete, _) => Kind::Delete, _ => Kind::Sensitive }
}

#[cfg(test)]
pub mod fake;
