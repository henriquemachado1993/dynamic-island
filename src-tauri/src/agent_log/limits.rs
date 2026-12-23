//! How much of the plan is left, as Codex and Copilot last wrote it in their conversations.

use super::tail::Tail;
use super::{follow, Agent};
use serde_json::Value;
use std::path::PathBuf;

/// A conversation may end before any limit is written, so a few are tried.
const FILES_TRIED: usize = 12;

/// One limit as read: minutes it takes to renew, percent left and when it renews.
type Reading = (Option<u64>, f64, Value);

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct PlanLimit {
    agent: Agent,
    /// How long the limit takes to renew, when the agent says it: 300 is five hours.
    minutes: Option<u64>,
    percent_left: f64,
    /// Seconds since 1970 or a date in text, as the agent wrote it.
    resets: Value,
}

/// A short limit and a longer one, each with its own renewal.
fn codex_limits(row: &Value) -> Option<Vec<Reading>> {
    let windows = &row["payload"]["rate_limits"];
    let read = |window: &Value| Some((window["window_minutes"].as_u64(), 100.0 - window["used_percent"].as_f64()?, window["resets_at"].clone()));
    let found: Vec<Reading> = [&windows["primary"], &windows["secondary"]].into_iter().filter_map(read).collect();
    (!found.is_empty()).then_some(found)
}

/// Quotas outside the plan come as zero of zero: they are not a limit that was reached.
fn copilot_limits(row: &Value) -> Option<Vec<Reading>> {
    let quotas = &row["data"]["quotaSnapshots"];
    let included = |quota: &&Value| quota["entitlementRequests"].as_f64().unwrap_or(0.0) > 0.0 && quota["isUnlimitedEntitlement"] != true;
    let quota = ["premium_interactions", "chat"].iter().map(|name| &quotas[*name]).find(included)?;
    Some(vec![(None, quota["remainingPercentage"].as_f64()?, quota["resetDate"].clone())])
}

fn last_limits(agent: Agent, mut files: Vec<PathBuf>) -> Vec<PlanLimit> {
    let read = match agent {
        Agent::Codex => codex_limits,
        Agent::Copilot => copilot_limits,
        // Claude Code is asked, and the last two do not write their limits in the conversation.
        Agent::Claude | Agent::Grok | Agent::Antigravity => return vec![],
    };
    files.sort_by_key(|path| std::cmp::Reverse(path.metadata().and_then(|file| file.modified()).ok()));
    let found = files.into_iter().take(FILES_TRIED).find_map(|path| Tail::new(path).read_new().ok()?.iter().rev().find_map(read));
    found.into_iter().flatten().map(|(minutes, left, resets)| PlanLimit { agent, minutes, percent_left: left.clamp(0.0, 100.0), resets }).collect()
}

#[tauri::command(async)]
pub fn agent_limits(agents: Vec<Agent>) -> Vec<PlanLimit> {
    let Some(home) = std::env::var_os("USERPROFILE").map(PathBuf::from) else { return vec![] };
    agents.into_iter().flat_map(|agent| last_limits(agent, follow::files_of(agent, &home))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_codex_window_is_told() {
        let row = json!({ "payload": { "rate_limits": { "primary": { "used_percent": 10, "window_minutes": 300, "resets_at": 1 }, "secondary": { "used_percent": 60, "resets_at": 2 } } } });
        assert_eq!(codex_limits(&row), Some(vec![(Some(300), 90.0, json!(1)), (None, 40.0, json!(2))]));
        assert_eq!(codex_limits(&json!({ "payload": { "rate_limits": null } })), None);
    }

    #[test]
    fn a_copilot_quota_outside_the_plan_is_not_a_limit() {
        let quota = |entitled: i32, left: f64| json!({ "entitlementRequests": entitled, "remainingPercentage": left, "resetDate": "2026-11-01" });
        let row = |premium: Value| json!({ "data": { "quotaSnapshots": { "premium_interactions": premium, "chat": quota(200, 91.9) } } });
        assert_eq!(copilot_limits(&row(quota(0, 0.0))).unwrap()[0].1, 91.9);
        assert_eq!(copilot_limits(&row(quota(300, 12.0))).unwrap()[0].1, 12.0);
    }
}
