//! Unread notifications, with the page each one is about.

use serde_json::Value;

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Notification { id: String, reason: String, title: String, repository: String, url: String, at: String }

/// GitHub gives the address for programs; this is the one for people. What has no page of its own opens the repository.
fn page_of(repository: &str, api_address: &str) -> String {
    let home = format!("https://github.com/{repository}");
    let mut end = api_address.rsplit('/');
    match (end.next(), end.next()) {
        (Some(number), Some("pulls")) => format!("{home}/pull/{number}"),
        (Some(number), Some("issues")) => format!("{home}/issues/{number}"),
        (Some(commit), Some("commits")) => format!("{home}/commit/{commit}"),
        (_, Some("releases")) => format!("{home}/releases"),
        _ => home,
    }
}

fn read_notification(entry: &Value) -> Option<Notification> {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_string();
    let repository = text(&entry["repository"]["full_name"]);
    Some(Notification {
        id: entry["id"].as_str()?.to_string(),
        reason: text(&entry["reason"]),
        title: text(&entry["subject"]["title"]),
        url: page_of(&repository, entry["subject"]["url"].as_str().unwrap_or_default()),
        at: text(&entry["updated_at"]),
        repository,
    })
}

/// Review requests are left out: they are already in the list of pull requests.
/// None when the answer is not a list: failing to read is not the same as having nothing.
pub fn read_inbox(answer: &str) -> Option<Vec<Notification>> {
    let entries: Vec<Value> = serde_json::from_str(answer).ok()?;
    Some(entries.iter().filter(|entry| entry["reason"] != "review_requested").filter_map(read_notification).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_kind_opens_its_page() {
        let open = |end: &str| page_of("a/b", &format!("https://api.github.com/repos/a/b/{end}"));
        assert_eq!(open("pulls/12"), "https://github.com/a/b/pull/12");
        assert_eq!(open("issues/3"), "https://github.com/a/b/issues/3");
        assert_eq!(open("releases/99"), "https://github.com/a/b/releases");
        assert_eq!(page_of("a/b", ""), "https://github.com/a/b");
    }

    #[test]
    fn a_review_request_is_not_listed_twice() {
        let entry = |id: &str, reason: &str| serde_json::json!({ "id": id, "reason": reason, "updated_at": "2026-12-22T10:00:00Z", "subject": { "title": "t", "url": null }, "repository": { "full_name": "a/b" } });
        let inbox = read_inbox(&serde_json::json!([entry("1", "mention"), entry("2", "review_requested")]).to_string()).unwrap();
        assert_eq!(inbox.iter().map(|n| n.id.as_str()).collect::<Vec<_>>(), ["1"]);
    }

    #[test]
    fn a_failed_reading_is_not_an_empty_inbox() {
        assert!(read_inbox("").is_none());
        assert!(read_inbox(r#"{"message":"Server Error"}"#).is_none());
        assert_eq!(read_inbox("[]"), Some(vec![]));
    }
}
