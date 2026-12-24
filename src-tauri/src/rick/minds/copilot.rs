//! Copilot CLI, the user's own, through ACP. It gets a home of its own, so the hooks, MCP servers and history of the
//! user stay out of it, and no tools. In that home it only finds the sign-in of the GitHub CLI.

use super::acp::Acp;
use super::{own_folder, Fail, Maker, Mind, Rules, Stop, AUTOMATIC};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

pub const MAKER: Maker = Maker { id: "copilot", is_local: false, open, is_proven: true, needs_key: false, program: find_copilot, models };
const CONVERSATIONS: &str = "session-state";
const FORGOTTEN_AFTER: Duration = Duration::from_secs(3600);
const HELPS_IN: Duration = Duration::from_secs(20);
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

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    sweep(&own_folder("copilot").join(CONVERSATIONS), FORGOTTEN_AFTER);
    // Then Copilot picks one for each request, which takes no effort.
    if model.is_empty() || model == AUTOMATIC { return talk_to(&[], rules) }
    // Not every model takes an effort, and it does not say which ones do.
    talk_to(&["--model", model, "--reasoning-effort", "low"], rules).or_else(|fail| if fail == Fail::Missing { talk_to(&["--model", model], rules) } else { Err(fail) })
}
fn talk_to(choice: &[&str], rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let arguments = [&["--acp", "--available-tools=", "--no-custom-instructions", "--disable-builtin-mcps", "--no-auto-update"], choice].concat();
    let talk = Acp::open(command(&arguments).ok_or(Fail::Missing)?, &own_folder("empty"), rules)?;
    Ok(Box::new(Copilot(Some(talk))))
}

/// Those left by an island that ended without closing them. One still going is written to all the time.
fn sweep(conversations: &Path, older_than: Duration) {
    for found in std::fs::read_dir(conversations).into_iter().flatten().flatten() {
        let is_old = found.metadata().and_then(|about| about.modified()).is_ok_and(|at| at.elapsed().is_ok_and(|age| age >= older_than));
        if is_old && found.path().join("events.jsonl").is_file() { let _ = std::fs::remove_dir_all(found.path()); }
    }
}

/// None only while it is being dropped.
struct Copilot(Option<Acp>);
impl Mind for Copilot {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        self.0.as_mut().ok_or(Fail::Offline)?.say(text, stop)
    }
}

/// It keeps every conversation in its home. Those of Rick are not worth keeping.
impl Drop for Copilot {
    fn drop(&mut self) {
        // The program has to end first, or it still holds the files.
        let Some(session) = self.0.take().map(|talk| talk.session.clone()) else { return };
        if session.chars().all(|letter| letter.is_ascii_hexdigit() || letter == '-') && !session.is_empty() {
            let _ = std::fs::remove_dir_all(own_folder("copilot").join(CONVERSATIONS).join(session));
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
}
