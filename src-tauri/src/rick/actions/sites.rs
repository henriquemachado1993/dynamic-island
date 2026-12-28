//! Opening a web page. The whole address is shown when the user is asked, because it can carry what was read before.

use super::known_sites::called;
use super::places::Places;
use super::{text, Done, Prepared};
use serde_json::{json, Value};

const WRONG: &str = "only a whole address of the web, such as https://www.youtube.com";
const LONGEST: usize = 500;

/// Plain letters only: a name with letters of other alphabets can look like another site.
fn checked(address: &str) -> Option<&str> {
    let rest = address.strip_prefix("https://")?;
    let host = rest.split(['/', '?', '#']).next()?;
    let is_name = host.contains('.') && !host.starts_with(['.', '-']) && host.bytes().all(|byte| byte.is_ascii_alphanumeric() || b".-".contains(&byte)) && !host.split('.').any(|part| part.is_empty() || part.starts_with("xn--")) && host.ends_with(|last: char| last.is_ascii_alphabetic());
    (is_name && address.len() <= LONGEST && address.bytes().all(|byte| byte.is_ascii_graphic() && !b"\"<>\\^`{|}".contains(&byte))).then_some(address)
}

pub fn is_web_address(address: &str) -> bool { checked(address).is_some() }

fn prepared(address: String, name: Option<String>) -> Prepared {
    Prepared::new(json!({ "address": address, "name": name }), move |_| if crate::shell::opens(&address) { Ok(Done::plainly()) } else { Err("Windows could not open the browser".into()) })
}
pub fn open(input: &Value, _: Places) -> Result<Prepared, String> {
    Ok(prepared(checked(text(input, "address").trim()).ok_or(WRONG)?.to_string(), None))
}
/// For who opens without an AI: the front page of a site by its name.
pub fn sure_site(asked: &str) -> Option<Prepared> { called(asked).map(|site| prepared(site.address, Some(site.name))) }

#[cfg(test)]
mod tests {
    use super::checked;

    #[test]
    fn only_pages_of_the_web_open() {
        for address in ["https://www.youtube.com", "https://www.google.com/search?q=bolo%20de%20cenoura", "https://a-b.com.br/x#y"] { assert!(checked(address).is_some(), "{address}") }
        for address in ["http://site.com", "file:///C:/Windows/notepad.exe", "C:\\Windows\\notepad.exe", "ms-settings:privacy", "https://", "https://localhost", "https://192.168.0.1/admin", "https://google.com@evil.com", "https://user:pass@site.com", "https://site.com:8080", "https://gооgle.com", "https://xn--ggle-0nda.com", "https://a.com/a b", "https://a.com/\"", "javascript:alert(1)", "https://.com", "https://a..com"] { assert!(checked(address).is_none(), "{address}") }
    }
}
