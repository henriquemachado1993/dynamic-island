//! Grok Build has a command for its limits, in the versions that list it in their help. Written from what another
//! program expects of it, and never seen for real.

use super::{Reading, MONTH, WEEK};
use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use serde_json::Value;
use std::process::Command;
use std::time::Duration;

const PATIENCE: Duration = Duration::from_secs(15);

fn run(arguments: &[&str]) -> Option<String> {
    let mut command = Command::new(find_program(&["grok.exe"])?);
    command.args(arguments).env("GROK_DISABLE_AUTOUPDATER", "1").env(crate::agent_pipe::OWN_RUN, "1").current_dir(std::env::temp_dir());
    run_quietly(command, PATIENCE).filter(|said| said.code == Some(0)).map(|said| said.out)
}

/// Where the command does not exist, the word could be taken as something said to Grok.
fn lists_usage(help: &str) -> bool { help.lines().any(|line| line.starts_with(char::is_whitespace) && line.split_whitespace().next() == Some("usage")) }

pub fn ask() -> Option<Vec<Reading>> {
    if !lists_usage(&run(&["--help"])?) { return None }
    read(&serde_json::from_str(run(&["usage", "--json"])?.trim()).ok()?)
}

fn read(usage: &Value) -> Option<Vec<Reading>> {
    if usage["status"] != "ok" { return None }
    let minutes = if usage["period"].as_str().is_some_and(|period| period.eq_ignore_ascii_case("monthly")) { MONTH } else { WEEK };
    Some(vec![(Some(minutes), 100.0 - usage["usedPercent"].as_f64()?, usage["resetsAt"].clone())])
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn it_is_asked_only_where_the_command_exists() {
        assert!(lists_usage("Grok Build\n\nCommands:\n  login   Sign in\n  usage   Show what is left\n"));
        assert!(!lists_usage("Usage: grok [OPTIONS]\n\nCommands:\n  login   Sign in and see usage\n"));
    }

    #[test]
    fn the_week_or_the_month_is_told() {
        let usage = |period: &str| read(&json!({ "status": "ok", "period": period, "usedPercent": 30, "resetsAt": "2027-01-02T00:00:00Z" }));
        assert_eq!(usage("weekly"), Some(vec![(Some(WEEK), 70.0, json!("2027-01-02T00:00:00Z"))]));
        assert_eq!(usage("monthly").unwrap()[0].0, Some(MONTH));
        assert_eq!(read(&json!({ "status": "signed_out" })), None);
    }
}
