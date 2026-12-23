//! Copilot CLI, the user's own, through ACP. It gets a home of its own, so the hooks, MCP servers and history of the
//! user stay out of it, and no tools. In that home it only finds the sign-in of the GitHub CLI.

use super::rpc::{Heard, Rpc};
use super::{json_in, own_folder, Fail, Maker, Mind, Rules, Stop};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

pub const MAKER: Maker = Maker { id: "copilot", is_local: false, open, is_here: || find_copilot().is_some(), models };
/// Copilot itself picks the model for each request. It takes no effort.
const AUTOMATIC: &str = "auto";
const CONVERSATIONS: &str = "session-state";
const FORGOTTEN_AFTER: Duration = Duration::from_secs(3600);
const HELPS_IN: Duration = Duration::from_secs(20);
/// What it says besides words. Anything about a tool means it is doing something.
const TOOL_NEWS: &[&str] = &["tool_call", "tool_call_update"];

/// The one that comes with VS Code only offers to install it.
fn find_copilot() -> Option<PathBuf> {
    find_program(&["copilot.exe", "copilot.cmd"]).filter(|found| !found.to_string_lossy().contains("copilot-shim"))
}
fn command(arguments: &[&str]) -> Option<Command> {
    let mut command = Command::new(find_copilot()?);
    command.args(arguments).env(crate::agent_pipe::OWN_RUN, "1").env("COPILOT_HOME", own_folder("copilot")).env("COPILOT_PLUGIN_DIR_ONLY", "true").env("COPILOT_AUTO_UPDATE", "false").env_remove("COPILOT_ALLOW_ALL");
    command.current_dir(own_folder("empty"));
    Some(command)
}

/// Its help lists them, under the setting named `model`.
fn models_in(help: &str) -> Vec<String> {
    help.lines().skip_while(|line| !line.trim_start().starts_with("`model`")).skip(1).take_while(|line| !line.trim_start().starts_with('`'))
        .filter_map(|line| line.trim().strip_prefix("- \"")?.strip_suffix('"')).map(String::from).collect()
}
fn models() -> Vec<String> {
    let help = command(&["help", "config"]).and_then(|command| run_quietly(command, HELPS_IN));
    // Without the list there is still the choice of Copilot itself. Which ones the plan of the user has is not said.
    help.map(|said| models_in(&said.out)).filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

struct Copilot {
    rpc: Option<Rpc>,
    session: String,
    /// Goes with the first request, because ACP has no place for it.
    rules: String,
}

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    sweep(&own_folder("copilot").join(CONVERSATIONS), FORGOTTEN_AFTER);
    if model.is_empty() || model == AUTOMATIC { return talk_to(&[], rules) }
    // Not every model takes an effort, and it does not say which ones do.
    talk_to(&["--model", model, "--reasoning-effort", "low"], rules).or_else(|fail| if fail == Fail::Missing { talk_to(&["--model", model], rules) } else { Err(fail) })
}
fn talk_to(choice: &[&str], rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let arguments = [&["--acp", "--available-tools=", "--no-custom-instructions", "--disable-builtin-mcps", "--no-auto-update"], choice].concat();
    let (mut rpc, stop) = (Rpc::start(command(&arguments).ok_or(Fail::Missing)?)?, Stop::default());
    rpc.ask("initialize", json!({ "protocolVersion": 1, "clientCapabilities": {} }), &stop, why)?;
    let started = rpc.ask("session/new", json!({ "cwd": own_folder("empty"), "mcpServers": [] }), &stop, why)?;
    let session = started["sessionId"].as_str().ok_or(Fail::Offline)?.to_string();
    let rules = format!("{} Answer every request only with JSON of this schema, with no other text: {}\n", rules.system, rules.schema);
    Ok(Box::new(Copilot { rpc: Some(rpc), session, rules }))
}

fn why(error: &Value) -> Fail {
    let text = error.to_string().to_lowercase();
    let says = |words: &[&str]| words.iter().any(|word| text.contains(word));
    if says(&["authentic", "-32000", "unauthorized"]) { Fail::SignedOut }
    else if says(&["quota", "limit", "premium"]) { Fail::Limit }
    else if says(&["model"]) { Fail::Missing }
    else { Fail::Offline }
}

impl Mind for Copilot {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        let rpc = self.rpc.as_mut().ok_or(Fail::Offline)?;
        let sent = rpc.send("session/prompt", json!({ "sessionId": self.session, "prompt": [{ "type": "text", "text": std::mem::take(&mut self.rules) + text }] }))?;
        let mut said = String::new();
        rpc.hear(sent, stop, |heard| match heard {
            Heard::Answer(answer) => Some(answer.map(|_| ()).map_err(|error| why(&error))),
            Heard::News { params, .. } => {
                let update = &params["update"];
                match update["sessionUpdate"].as_str().unwrap_or_default() {
                    "agent_message_chunk" => said += update["content"]["text"].as_str().unwrap_or_default(),
                    news if TOOL_NEWS.contains(&news) => return Some(Err(Fail::Meddled)),
                    _ => {}
                }
                None
            }
        })?;
        Ok(json_in(&said))
    }
}

/// Those left by an island that ended without closing them. One still going is written to all the time.
fn sweep(conversations: &Path, older_than: Duration) {
    for found in std::fs::read_dir(conversations).into_iter().flatten().flatten() {
        let is_old = found.metadata().and_then(|about| about.modified()).is_ok_and(|at| at.elapsed().is_ok_and(|age| age >= older_than));
        if is_old && found.path().join("events.jsonl").is_file() { let _ = std::fs::remove_dir_all(found.path()); }
    }
}

/// It keeps every conversation in its home. Those of Rick are not worth keeping.
impl Drop for Copilot {
    fn drop(&mut self) {
        self.rpc = None;
        if self.session.chars().all(|letter| letter.is_ascii_hexdigit() || letter == '-') && !self.session.is_empty() {
            let _ = std::fs::remove_dir_all(own_folder("copilot").join(CONVERSATIONS).join(&self.session));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_models_come_from_its_help() {
        let help = "  `memory`: x\n    - \"no\"\n\n  `model`: AI model to use\n    this list\n    - \"gpt-6-luna\"\n    - \"mai-code-2\"\n\n  `mouse`: y\n    - \"no\"\n";
        assert_eq!(models_in(help), ["gpt-6-luna", "mai-code-2"]);
        assert!(models_in("").is_empty());
    }

    #[test]
    fn only_old_conversations_are_swept() {
        let home = std::env::temp_dir().join("rick-sweep-test");
        for name in ["conversation", "other"] { std::fs::create_dir_all(home.join(name)).unwrap() }
        std::fs::write(home.join("conversation/events.jsonl"), "").unwrap();
        sweep(&home, Duration::from_secs(60));
        assert!(home.join("conversation").exists());
        sweep(&home, Duration::ZERO);
        assert!(!home.join("conversation").exists() && home.join("other").exists());
        std::fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn a_failure_says_why() {
        for (message, fail) in [("Authentication required", Fail::SignedOut), ("You have exceeded your premium request quota", Fail::Limit), ("Model \"x\" is not available", Fail::Missing), ("socket closed", Fail::Offline)] {
            assert_eq!(why(&json!({ "code": 1, "message": message })), fail, "{message}");
        }
    }
}
