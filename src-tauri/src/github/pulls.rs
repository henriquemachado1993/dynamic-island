//! Open pull requests: the user's own and the ones waiting for their review.

use serde_json::Value;

pub const QUERY: &str = r#"
fragment pull on PullRequest { number title url isDraft mergeable reviewDecision repository { nameWithOwner } author { login } headRefName createdAt
  timelineItems(last: 1, itemTypes: [REVIEW_REQUESTED_EVENT]) { nodes { ... on ReviewRequestedEvent { createdAt } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes { __typename
    ... on CheckRun { status conclusion checkSuite { workflowRun { databaseId } } }
    ... on StatusContext { state } } } } } } } }
query {
  mine: search(query: "is:open is:pr author:@me archived:false sort:updated-desc", type: ISSUE, first: 15) { nodes { ...pull } }
  waiting: search(query: "is:open is:pr review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: 15) { nodes { ...pull } }
}"#;

/// `failed_runs` are the GitHub Actions runs that can be started again.
#[derive(serde::Serialize, Clone, Debug, PartialEq, Default)]
pub struct Checks { total: usize, done: usize, failed: usize, failed_runs: Vec<u64> }

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Pull {
    repository: String,
    number: u64,
    title: String,
    url: String,
    author: String,
    branch: String,
    /// When the last review was asked for, or when it was opened.
    asked_at: String,
    draft: bool,
    conflicts: bool,
    /// "APPROVED", "CHANGES_REQUESTED", "REVIEW_REQUIRED" or empty when the repository asks for none.
    review: String,
    checks: Checks,
}

#[derive(serde::Serialize, Clone, Debug, PartialEq, Default)]
pub struct Pulls { mine: Vec<Pull>, waiting: Vec<Pull> }

fn text(value: &Value) -> String {
    value.as_str().unwrap_or_default().to_string()
}

fn is_done(check: &Value) -> bool {
    check["status"] == "COMPLETED" || matches!(check["state"].as_str(), Some("SUCCESS" | "FAILURE" | "ERROR"))
}

fn has_failed(check: &Value) -> bool {
    let result = check["conclusion"].as_str().or(check["state"].as_str());
    matches!(result, Some("FAILURE" | "ERROR" | "TIMED_OUT" | "STARTUP_FAILURE" | "ACTION_REQUIRED" | "CANCELLED"))
}

fn count_checks(checks: &[Value]) -> Checks {
    let failed: Vec<_> = checks.iter().filter(|check| has_failed(check)).collect();
    let mut failed_runs: Vec<_> = failed.iter().filter_map(|check| check["checkSuite"]["workflowRun"]["databaseId"].as_u64()).collect();
    failed_runs.sort_unstable();
    failed_runs.dedup();
    Checks { total: checks.len(), done: checks.iter().filter(|check| is_done(check)).count(), failed: failed.len(), failed_runs }
}

fn asked_at(node: &Value) -> String {
    let request = &node["timelineItems"]["nodes"][0]["createdAt"];
    text(if request.is_string() { request } else { &node["createdAt"] })
}

/// A deleted account has no author, and a repository out of reach comes as null.
fn read_pull(node: &Value) -> Option<Pull> {
    let checks = node["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["contexts"]["nodes"].as_array();
    Some(Pull {
        number: node["number"].as_u64()?,
        repository: text(&node["repository"]["nameWithOwner"]),
        title: text(&node["title"]),
        url: text(&node["url"]),
        author: text(&node["author"]["login"]),
        branch: text(&node["headRefName"]),
        asked_at: asked_at(node),
        draft: node["isDraft"] == true,
        conflicts: node["mergeable"] == "CONFLICTING",
        review: text(&node["reviewDecision"]),
        checks: checks.map(|checks| count_checks(checks)).unwrap_or_default(),
    })
}

/// Some organizations refuse part of the search: what came is still shown.
pub fn read_pulls(answer: &str) -> Option<Pulls> {
    let answer: Value = serde_json::from_str(answer).ok()?;
    let list = |name: &str| Some(answer["data"][name]["nodes"].as_array()?.iter().filter_map(read_pull).collect());
    Some(Pulls { mine: list("mine")?, waiting: list("waiting")? })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn run(status: &str, conclusion: Value, id: u64) -> Value {
        json!({ "__typename": "CheckRun", "status": status, "conclusion": conclusion, "checkSuite": { "workflowRun": { "databaseId": id } } })
    }

    #[test]
    fn checks_from_actions_and_from_other_services_add_up() {
        let checks = [run("COMPLETED", json!("SUCCESS"), 1), run("COMPLETED", json!("FAILURE"), 2), run("COMPLETED", json!("TIMED_OUT"), 2),
            run("IN_PROGRESS", Value::Null, 3), json!({ "state": "PENDING" }), json!({ "state": "ERROR" }), run("COMPLETED", json!("SKIPPED"), 4)];
        assert_eq!(count_checks(&checks), Checks { total: 7, done: 5, failed: 3, failed_runs: vec![2] });
    }

    #[test]
    fn a_review_counts_from_when_it_was_asked() {
        let asked = json!({ "createdAt": "2026-01-01T00:00:00Z", "timelineItems": { "nodes": [{ "createdAt": "2026-12-22T10:00:00Z" }] } });
        assert_eq!(asked_at(&asked), "2026-12-22T10:00:00Z");
        assert_eq!(asked_at(&json!({ "createdAt": "2026-01-01T00:00:00Z", "timelineItems": { "nodes": [] } })), "2026-01-01T00:00:00Z");
    }

    #[test]
    fn reads_what_came_and_skips_what_was_refused() {
        let pull = json!({ "number": 7, "title": "New cart", "url": "https://github.com/a/b/pull/7", "isDraft": false, "mergeable": "CONFLICTING",
            "reviewDecision": null, "repository": { "nameWithOwner": "a/b" }, "author": null, "commits": { "nodes": [{ "commit": { "statusCheckRollup": null } }] } });
        let answer = json!({ "data": { "mine": { "nodes": [pull, null] }, "waiting": { "nodes": [] } }, "errors": [{ "type": "FORBIDDEN" }] });
        let pulls = read_pulls(&answer.to_string()).unwrap();
        assert_eq!((pulls.mine.len(), pulls.waiting.len()), (1, 0));
        assert_eq!((pulls.mine[0].conflicts, pulls.mine[0].author.as_str(), pulls.mine[0].checks.total), (true, "", 0));
        assert!(read_pulls("").is_none() && read_pulls(r#"{"data":null}"#).is_none());
    }
}
