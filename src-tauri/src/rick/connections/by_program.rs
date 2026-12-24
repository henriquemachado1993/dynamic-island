//! A system that is a program of this computer, which talks in lines of JSON. The user wrote the command: Rick can neither
//! make nor change one.

use super::{Carrier, Trouble};
use crate::installed::find_program;
use crate::rick::minds::line_program::LineProgram;
use crate::rick::minds::Stop;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

/// As a terminal would: spaces separate, quotes keep together.
fn pieces(line: &str) -> Vec<String> {
    let (mut found, mut piece, mut is_quoted, mut has_piece) = (vec![], String::new(), false, false);
    for letter in line.chars() {
        match letter {
            '"' => { is_quoted = !is_quoted; has_piece = true }
            letter if letter.is_whitespace() && !is_quoted => { if has_piece { found.push(std::mem::take(&mut piece)) } has_piece = false }
            letter => { piece.push(letter); has_piece = true }
        }
    }
    if has_piece { found.push(piece) }
    found
}
/// Many come through npm or Python, where the name alone is a batch file.
fn found(name: &str) -> Option<PathBuf> {
    let path = PathBuf::from(name);
    if path.is_absolute() { return path.is_file().then_some(path) }
    if name.contains(['/', '\\']) { return None }
    let names: Vec<_> = if path.extension().is_some() { vec![name.into()] } else { ["exe", "cmd", "bat"].map(|end| format!("{name}.{end}")).into() };
    find_program(&names.iter().map(String::as_str).collect::<Vec<_>>())
}

pub struct ByProgram(LineProgram);
impl ByProgram {
    /// `known_as` is the name the user gave to the connection.
    pub fn start(known_as: &str, line: &str, variables: impl IntoIterator<Item = (String, String)>) -> Result<Self, Trouble> {
        let pieces = pieces(line);
        let (name, given) = pieces.split_first().ok_or(Trouble::Wrong("there is no command".into()))?;
        let mut command = Command::new(found(name).ok_or_else(|| Trouble::Wrong(format!("{name}: this program was not found")))?);
        command.args(given).envs(variables).current_dir(std::env::var_os("USERPROFILE").map_or_else(std::env::temp_dir, PathBuf::from));
        LineProgram::tied(command, known_as).map(ByProgram).map_err(|_| Trouble::Wrong(format!("{name}: it did not start")))
    }
}

/// The old ones ask back. Only whether someone is there gets an answer.
fn reply_to(request: &Value) -> Value {
    if request["method"] == "ping" { json!({ "jsonrpc": "2.0", "id": request["id"], "result": {} }) }
    else { json!({ "jsonrpc": "2.0", "id": request["id"], "error": { "code": -32601, "message": "not available" } }) }
}

impl Carrier for ByProgram {
    fn carry(&mut self, message: &Value, _: &[(String, String)], within: Duration, stop: &Stop) -> Result<Option<Value>, Trouble> {
        self.0.write(message)?;
        let Some(id) = message.get("id") else { return Ok(None) };
        let stop = stop.within(within);
        loop {
            let line = self.0.wait_for(&stop, Some).map_err(|fail| match (Trouble::from(fail), self.0.complaints()) {
                (Trouble::Offline, words) if !words.trim().is_empty() => Trouble::Wrong(words.trim().chars().take(300).collect()),
                (trouble, _) => trouble,
            })?;
            if line.get("method").is_some() { if line.get("id").is_some() { self.0.write(&reply_to(&line))? } }
            else if line["id"] == *id { return Ok(Some(line)) }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_is_cut_as_a_terminal_does() {
        assert_eq!(pieces(r#"npx -y  @me/server "C:\My files" --name="a b" "" "#), ["npx", "-y", "@me/server", r"C:\My files", "--name=a b", ""]);
        assert!(pieces("  ").is_empty());
    }

    #[test]
    fn a_program_that_is_not_here_says_so() {
        for line in ["", "no-such-program-here", r"C:\no\such.exe", r"..\sneaky.exe"] { assert!(matches!(ByProgram::start("", line, []), Err(Trouble::Wrong(_))), "{line}") }
    }
}
