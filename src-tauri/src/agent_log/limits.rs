//! How much of the plan is left, as Codex and Copilot last wrote it in their conversations.

use super::tail::Tail;
use super::{follow, Agent};
use serde_json::Value;
use std::path::PathBuf;

/// A conversation may end before any limit is written, so a few are tried.
const FILES_TRIED: usize = 12;

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct PlanLimit {
    agent: Agent,
    percent_left: f64,
    /// Seconds since 1970 or a date in text, as the agent wrote it.
    resets: Value,
}

fn codex_limit(row: &Value) -> Option<(f64, Value)> {
    let windows = &row["payload"]["rate_limits"];
    let windows = [&windows["primary"], &windows["secondary"]].into_iter().filter_map(|window| Some((window["used_percent"].as_f64()?, window)));
    let (used, window) = windows.max_by(|a, b| a.0.total_cmp(&b.0))?;
    Some((100.0 - used, window["resets_at"].clone()))
}

/// Quotas outside the plan come as zero of zero: they are not a limit that was reached.
fn copilot_limit(row: &Value) -> Option<(f64, Value)> {
    let quotas = &row["data"]["quotaSnapshots"];
    let included = |quota: &&Value| quota["entitlementRequests"].as_f64().unwrap_or(0.0) > 0.0 && quota["isUnlimitedEntitlement"] != true;
    let quota = ["premium_interactions", "chat"].iter().map(|name| &quotas[*name]).find(included)?;
    Some((quota["remainingPercentage"].as_f64()?, quota["resetDate"].clone()))
}

fn last_limit(agent: Agent, mut files: Vec<PathBuf>) -> Option<PlanLimit> {
    let read = match agent {
        Agent::Codex => codex_limit,
        Agent::Copilot => copilot_limit,
        Agent::Claude => return None,
    };
    files.sort_by_key(|path| std::cmp::Reverse(path.metadata().and_then(|file| file.modified()).ok()));
    let (left, resets) = files.into_iter().take(FILES_TRIED).find_map(|path| Tail::new(path).read_new().ok()?.iter().rev().find_map(read))?;
    Some(PlanLimit { agent, percent_left: left.clamp(0.0, 100.0), resets })
}

#[tauri::command(async)]
pub fn agent_limits(agents: Vec<Agent>) -> Vec<PlanLimit> {
    let Some(home) = std::env::var_os("USERPROFILE").map(PathBuf::from) else { return vec![] };
    agents.into_iter().filter_map(|agent| last_limit(agent, follow::files_of(agent, &home))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_tightest_codex_window_counts() {
        let row = json!({ "payload": { "rate_limits": { "primary": { "used_percent": 10, "resets_at": 1 }, "secondary": { "used_percent": 60, "resets_at": 2 } } } });
        assert_eq!(codex_limit(&row), Some((40.0, json!(2))));
        assert_eq!(codex_limit(&json!({ "payload": { "rate_limits": null } })), None);
    }

    #[test]
    fn a_copilot_quota_outside_the_plan_is_not_a_limit() {
        let quota = |entitled: i32, left: f64| json!({ "entitlementRequests": entitled, "remainingPercentage": left, "resetDate": "2026-11-01" });
        let row = |premium: Value| json!({ "data": { "quotaSnapshots": { "premium_interactions": premium, "chat": quota(200, 91.9) } } });
        assert_eq!(copilot_limit(&row(quota(0, 0.0))).unwrap().0, 91.9);
        assert_eq!(copilot_limit(&row(quota(300, 12.0))).unwrap().0, 12.0);
    }
}
