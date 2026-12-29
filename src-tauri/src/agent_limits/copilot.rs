//! Copilot's quota, asked of GitHub with the user's own `gh`. GitHub does not document this answer: anything unexpected
//! in it is no answer.

use super::{Reading, MONTH};
use serde_json::Value;

pub fn ask() -> Option<Vec<Reading>> {
    let said = crate::github::ask(&["api", "copilot_internal/user"]).filter(|said| said.code == Some(0))?;
    read(&serde_json::from_str(&said.out).ok()?)
}

/// Quotas outside the plan come as zero of zero: they are not a limit that was reached.
fn read(account: &Value) -> Option<Vec<Reading>> {
    let quotas = &account["quota_snapshots"];
    let is_limited = |quota: &&Value| quota["entitlement"].as_f64().unwrap_or(0.0) > 0.0 && quota["unlimited"] != true;
    let quota = ["premium_interactions", "chat"].iter().map(|name| &quotas[*name]).find(is_limited)?;
    let resets = [&account["quota_reset_date_utc"], &account["quota_reset_date"]].into_iter().find(|date| date.is_string()).cloned().unwrap_or_default();
    Some(vec![(Some(MONTH), quota["percent_remaining"].as_f64()?, resets)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn account(premium: Value) -> Value {
        json!({ "quota_reset_date": "2027-01-01", "quota_snapshots": { "chat": { "entitlement": 200, "percent_remaining": 95.3, "unlimited": false }, "premium_interactions": premium } })
    }

    #[test]
    fn the_quota_of_the_plan_is_told_and_not_one_that_is_outside_of_it() {
        assert_eq!(read(&account(json!({ "entitlement": 0, "percent_remaining": 0, "unlimited": false }))), Some(vec![(Some(MONTH), 95.3, json!("2027-01-01"))]));
        assert_eq!(read(&account(json!({ "entitlement": 300, "percent_remaining": 12, "unlimited": false }))).unwrap()[0].1, 12.0);
        assert_eq!(read(&account(json!({ "entitlement": 300, "percent_remaining": 100, "unlimited": true }))).unwrap()[0].1, 95.3);
        assert_eq!(read(&json!({ "message": "Not Found" })), None);
    }
}
