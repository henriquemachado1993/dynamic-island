//! Grok Build, the user's own, through ACP. Written from its public source and guide, without having it: see
//! docs/rick.md for what is still to be proven.

use super::acp::Acp;
use super::{own_folder, Fail, Maker, Mind, Rules, AUTOMATIC};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

pub const MAKER: Maker = Maker { id: "grok", is_local: false, is_proven: false, open, needs_key: false, program: find_grok, models };
const LISTS_IN: Duration = Duration::from_secs(20);

/// A profile with no tools at all is refused, and one with an unknown name gets every tool back. So it has the one that
/// only asks the user something, which Rick refuses too, and the others are denied by name as well.
const PROFILE: &str = "---
name: rick
description: Answers with JSON and does nothing by itself
promptMode: full
permissionMode: dontAsk
tools: [AskUserQuestion]
disallowedTools: [Bash, Read, Edit, Write, Grep, Glob, WebFetch, WebSearch, Agent]
mcpInheritance: none
agentsMd: false
discoverSkills: false
---
You only answer with the JSON you are asked for. You never use tools.
";
/// What it would otherwise bring along from other programs, and from conversations before.
const LEFT_OUT: &[&str] = &["GROK_CLAUDE_HOOKS_ENABLED", "GROK_CLAUDE_MCPS_ENABLED", "GROK_CLAUDE_RULES_ENABLED", "GROK_CLAUDE_SKILLS_ENABLED", "GROK_CLAUDE_AGENTS_ENABLED", "GROK_CURSOR_HOOKS_ENABLED", "GROK_CURSOR_MCPS_ENABLED", "GROK_MANAGED_MCPS_ENABLED", "GROK_MEMORY"];

fn find_grok() -> Option<PathBuf> {
    find_program(&["grok.exe", "grok.cmd"])
}
fn command() -> Option<Command> {
    let mut command = Command::new(find_grok()?);
    command.envs(LEFT_OUT.iter().map(|name| (name, "0"))).env("GROK_DISABLE_AUTOUPDATER", "1").env(crate::agent_pipe::OWN_RUN, "1").current_dir(own_folder("empty"));
    Some(command)
}

/// Only the names: how the rest of each line looks is not documented.
fn models_in(list: &str) -> Vec<String> {
    let names = list.split(|letter: char| !(letter.is_ascii_alphanumeric() || "-._".contains(letter))).filter(|word| word.starts_with("grok-") && word.len() > "grok-".len());
    let mut models = vec![];
    for name in names { if !models.iter().any(|known| known == name) { models.push(name.to_string()) } }
    models
}
fn models() -> Vec<String> {
    let list = command().and_then(|mut command| { command.arg("models"); run_quietly(command, LISTS_IN) });
    list.map(|said| models_in(&said.out)).filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let profile = own_folder("grok").join("rick.md");
    std::fs::write(&profile, PROFILE).map_err(|_| Fail::Offline)?;
    let mut command = command().ok_or(Fail::Missing)?;
    command.args(["agent", "--no-leader", "--agent-profile"]).arg(profile);
    if !model.is_empty() && model != AUTOMATIC { command.args(["--model", model]); }
    command.arg("stdio");
    Ok(Box::new(Acp::open(command, &own_folder("empty"), rules)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_names_of_the_models_are_found_in_any_list() {
        assert_eq!(models_in("Available:\n* grok-4.6 (default)\n  grok-code-fast-1  \"grok-4.6\"\n"), ["grok-4.6", "grok-code-fast-1"]);
        assert!(models_in("You are not signed in to grok. Run grok login").is_empty());
    }
}
