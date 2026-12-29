//! Codex tells its limits through its `app-server`, without a conversation.

use super::Reading;
use crate::agent_pipe::OWN_RUN;
use crate::installed::find_codex;
use crate::rick::minds::rpc::Rpc;
use crate::rick::minds::{Fail, Stop};
use serde_json::{json, Value};
use std::process::Command;
use std::time::Duration;

const PATIENCE: Duration = Duration::from_secs(15);

pub fn ask() -> Option<Vec<Reading>> {
    let mut command = Command::new(find_codex()?);
    command.arg("app-server").env(OWN_RUN, "1").current_dir(std::env::temp_dir());
    let (stop, why) = (Stop::lasting(PATIENCE), |_: &Value| Fail::Offline);
    let mut codex = Rpc::of_the_island(command).ok()?;
    codex.ask("initialize", json!({ "clientInfo": { "name": "dynamic-island", "version": env!("CARGO_PKG_VERSION") } }), &stop, why).ok()?;
    codex.tell("initialized").ok()?;
    Some(read(&codex.ask("account/rateLimits/read", json!({}), &stop, why).ok()?["rateLimits"]))
}

fn read(limits: &Value) -> Vec<Reading> {
    let window = |window: &Value| Some((window["windowDurationMins"].as_u64(), 100.0 - window["usedPercent"].as_f64()?, window["resetsAt"].clone()));
    [&limits["primary"], &limits["secondary"]].into_iter().filter_map(window).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The free plan has only one, of a month, as told on 2026-12-29.
    #[test]
    fn every_window_is_told() {
        let month = json!({ "usedPercent": 72, "windowDurationMins": 43200, "resetsAt": 1798894760 });
        assert_eq!(read(&json!({ "primary": month, "secondary": null })), [(Some(43200), 28.0, json!(1798894760))]);
        assert_eq!(read(&json!({ "primary": month, "secondary": { "usedPercent": 5, "windowDurationMins": 10080, "resetsAt": 2 } })).len(), 2);
        assert!(read(&Value::Null).is_empty());
    }
}
