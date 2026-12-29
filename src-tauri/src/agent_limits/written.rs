//! How much of the plan is left, as Codex and Copilot last wrote it in their conversations.

use super::Reading;
use crate::agent_log::tail::Tail;
use crate::agent_log::{follow, Agent};
use serde_json::Value;
use std::path::PathBuf;

/// A conversation may end before any limit is written, so a few are tried.
const FILES_TRIED: usize = 12;
/// VS Code's Codex leaves a file with one line each time it opens, and nobody said anything in them.
const EMPTY_FILES_PASSED: usize = 200;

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

fn last_in(mut files: Vec<PathBuf>, read: fn(&Value) -> Option<Vec<Reading>>) -> Option<Vec<Reading>> {
    files.sort_by_key(|path| std::cmp::Reverse(path.metadata().and_then(|file| file.modified()).ok()));
    let conversations = files.into_iter().take(FILES_TRIED + EMPTY_FILES_PASSED).filter_map(|path| Tail::new(path).read_new().ok()).filter(|rows| rows.len() > 1);
    conversations.take(FILES_TRIED).find_map(|rows| rows.iter().rev().find_map(read))
}

pub fn last_limits(agent: Agent) -> Vec<Reading> {
    let read = match agent {
        Agent::Codex => codex_limits,
        Agent::Copilot => copilot_limits,
        // The others do not write their limits in the conversation.
        Agent::Claude | Agent::Grok | Agent::Antigravity => return vec![],
    };
    let Some(home) = std::env::var_os("USERPROFILE").map(PathBuf::from) else { return vec![] };
    last_in(follow::files_of(agent, &home), read).unwrap_or_default()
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
    fn conversations_where_nothing_was_said_do_not_hide_the_one_with_the_limits() {
        let folder = std::env::temp_dir().join(format!("island-limits-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let row = json!({ "payload": { "rate_limits": { "primary": { "used_percent": 53, "window_minutes": 43200, "resets_at": 1 } } } });
        let talk = folder.join("talk.jsonl");
        std::fs::write(&talk, format!("{{\"type\":\"session_meta\"}}\n{row}\n")).unwrap();
        let long_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
        std::fs::File::options().write(true).open(&talk).unwrap().set_modified(long_ago).unwrap();
        let empty = (0..FILES_TRIED + 3).map(|n| { let path = folder.join(format!("{n}.jsonl")); std::fs::write(&path, "{\"type\":\"session_meta\"}\n").unwrap(); path });
        let files: Vec<_> = empty.chain([talk.clone()]).collect();
        assert_eq!(last_in(files, codex_limits), Some(vec![(Some(43200), 47.0, json!(1))]));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_copilot_quota_outside_the_plan_is_not_a_limit() {
        let quota = |entitled: i32, left: f64| json!({ "entitlementRequests": entitled, "remainingPercentage": left, "resetDate": "2026-11-01" });
        let row = |premium: Value| json!({ "data": { "quotaSnapshots": { "premium_interactions": premium, "chat": quota(200, 91.9) } } });
        assert_eq!(copilot_limits(&row(quota(0, 0.0))).unwrap()[0].1, 91.9);
        assert_eq!(copilot_limits(&row(quota(300, 12.0))).unwrap()[0].1, 12.0);
    }
}
