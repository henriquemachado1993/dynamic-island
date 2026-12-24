//! What opens a connection: keys, variables of a program, or a sign-in. All of it is in the Credential Manager of Windows,
//! under the id of the connection, and never goes back to the page.

use crate::rick::minds::key_vault::{forget_text, keep_text, kept_under, read_text};
use std::collections::BTreeMap;

/// Everything the browser's sign-in gave, and where to ask for more of it.
#[derive(Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct SignedIn { pub token: String, pub refresh: String, pub ask_at: String, pub client: String, pub client_secret: String, pub resource: String }

#[derive(Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Access {
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    #[serde(default)]
    pub variables: BTreeMap<String, String>,
    /// Never comes from the page.
    #[serde(default)]
    pub signed_in: Option<SignedIn>,
}
impl Access {
    pub fn all_headers(&self) -> Vec<(String, String)> {
        let signed = self.signed_in.iter().map(|signed| ("Authorization".to_string(), format!("Bearer {}", signed.token)));
        self.headers.iter().filter(|(name, _)| self.signed_in.is_none() || !name.eq_ignore_ascii_case("authorization")).map(|(name, value)| (name.clone(), value.clone())).chain(signed).collect()
    }
}

const PLACE: &str = "connection-";
fn name_of(id: &str) -> String { format!("{PLACE}{id}") }
pub fn keep(id: &str, access: &Access) -> bool {
    serde_json::to_string(access).is_ok_and(|text| keep_text(&name_of(id), &text))
}
pub fn read(id: &str) -> Access {
    read_text(&name_of(id)).and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default()
}
pub fn forget(id: &str) -> bool { forget_text(&name_of(id)) }
/// Moves what opens `from` to `to`. When Windows does not keep it, `to` stays with what it had.
pub fn take_place(from: &str, to: &str) -> bool {
    let (given, before) = (read(from), read(to));
    let put = |access: &Access| if *access == Access::default() { forget(to) } else { keep(to, access) };
    let is_moved = put(&given);
    if !is_moved { put(&before); }
    forget(from);
    is_moved
}
/// For the uninstaller.
pub fn forget_all() { for name in kept_under(PLACE) { forget_text(&name); } }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_sign_in_is_kept_whole_and_forgotten() {
        let id = format!("test-{}", std::process::id());
        let access = Access { signed_in: Some(SignedIn { token: "é".repeat(6000), refresh: "r".into(), ..Default::default() }), ..Default::default() };
        assert!(keep(&id, &access) && read(&id) == access);
        assert!(kept_under(PLACE).contains(&name_of(&id)));
        let short = Access { headers: [("X-Key".to_string(), "abc".to_string())].into(), ..Default::default() };
        assert!(keep(&id, &short) && read(&id) == short);
        assert!(forget(&id) && read(&id) == Access::default());
    }

    #[test]
    fn a_key_that_worked_takes_the_place_of_the_other() {
        let [tried, used] = ["tried", "used"].map(|name| format!("{name}-{}", std::process::id()));
        let with = |key: &str| Access { headers: [("X-Key".to_string(), key.to_string())].into(), ..Default::default() };
        assert!(keep(&used, &with("old")) && keep(&tried, &with("new")));
        assert!(take_place(&tried, &used));
        assert!(read(&used) == with("new") && read(&tried) == Access::default());
        // One that needs no key any more.
        assert!(take_place(&tried, &used) && read(&used) == Access::default());
    }

    #[test]
    fn a_sign_in_takes_the_place_of_a_key() {
        let access = Access { headers: [("authorization".to_string(), "old".to_string()), ("X-Team".to_string(), "a".to_string())].into(), signed_in: Some(SignedIn { token: "new".into(), ..Default::default() }), ..Default::default() };
        assert_eq!(access.all_headers(), [("X-Team".into(), "a".into()), ("Authorization".into(), "Bearer new".into())]);
    }
}
