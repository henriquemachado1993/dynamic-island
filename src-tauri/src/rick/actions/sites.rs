//! Opening a web page. The whole address is shown when the user is asked, because it can carry what was read before.

use super::browsers;
use super::known_sites::{called, host_of, is_known_host, name_of_front};
use super::places::Places;
use super::plain_words::{plain, words};
use super::site_searches::{in_its_program, inside, place_first};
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
    let address = checked(text(input, "address").trim()).ok_or(WRONG)?.to_string();
    let name = name_of_front(&address).map(String::from);
    Ok(prepared(address, name))
}
/// In the browser asked for, or in the default one when none was. None when it is not installed.
fn prepared_in(browser: &str, address: String, facts: Value) -> Option<Prepared> {
    let chosen = if browser.is_empty() { None } else { Some(browsers::called(browser)?) };
    Some(Prepared::new(facts, move |_| {
        let is_open = match &chosen { Some(browser) => crate::shell::opens_with(&browser.file, &address), None => crate::shell::opens(&address) };
        if is_open { Ok(Done::plainly()) } else { Err("Windows could not open the browser".into()) }
    }))
}
/// For who opens without an AI: the front page of a site by its name.
pub fn sure_site(asked: &str, browser: &str) -> Option<Prepared> {
    let site = called(asked)?;
    prepared_in(browser, site.address.clone(), json!({ "address": site.address, "name": site.name }))
}
/// The same, for what the user looks for inside a site. Without `wanted`, the words come after the name of the place.
pub fn sure_search(place: &str, wanted: &str, browser: &str) -> Option<Prepared> {
    let search = if wanted.is_empty() { place_first(place) } else { inside(place, wanted) }?;
    let facts = json!({ "address": search.address, "name": search.name, "words": search.words });
    // The program is better than the page, when it is here and no browser was asked for.
    if let Some(address) = in_its_program(&search).filter(|_| browser.is_empty() && super::sure_program(search.name).is_some_and(|program| program.is_exact)) {
        return Some(Prepared::new(facts, move |_| if crate::shell::opens(&address) { Ok(Done::plainly()) } else { Err("Windows could not open the program".into()) }));
    }
    prepared_in(browser, search.address, facts)
}

/// What sites call the place of a search. It says nothing about the user.
const OF_A_SEARCH: &[&str] = &["search", "results", "maps", "q", "query", "search_query", "k", "s"];
/// Without what the address hides behind "%20" and "+". None when it is not readable.
fn unhidden(text: &str) -> Option<String> {
    let mut bytes = vec![];
    let mut left = text.bytes();
    while let Some(byte) = left.next() {
        bytes.push(match byte { b'+' => b' ', b'%' => u8::from_str_radix(std::str::from_utf8(&[left.next()?, left.next()?]).ok()?, 16).ok()?, other => other });
    }
    String::from_utf8(bytes).ok()
}
/// Whether opening it tells the site nothing but what the user has just said: a known site, or one whose address they said,
/// and after it only the place of a search and words of theirs. Anything else could be something read before, on its way out.
pub fn tells_only_what_was_said(address: &str, said: &str) -> bool {
    let Some(address) = checked(address.trim()) else { return false };
    let (host, theirs) = (host_of(address), words(said));
    let is_said = plain(said).split_whitespace().any(|word| word.trim_matches(|letter: char| !letter.is_alphanumeric()).trim_start_matches("www.") == host.trim_start_matches("www.").to_lowercase());
    if !is_known_host(host) && !is_said { return false }
    let after = &address["https://".len() + host.len()..];
    after.split(['/', '?', '&', '=', '#']).all(|part| OF_A_SEARCH.contains(&part) || unhidden(part).is_some_and(|part| words(&part).iter().all(|word| theirs.contains(word))))
}

#[cfg(test)]
mod tests {
    use super::{checked, tells_only_what_was_said};

    #[test]
    fn an_address_with_only_what_the_user_said_carries_nothing_out() {
        let said = "abre o youtube e procura bolo de cenoura fácil";
        for address in ["https://www.youtube.com", "https://youtube.com/", "https://www.youtube.com/results?search_query=bolo+de%20cenoura+f%C3%A1cil", "https://www.google.com/search?q=bolo%20cenoura"] { assert!(tells_only_what_was_said(address, said), "{address}") }
        for address in ["https://evil.com", "https://www.youtube.com.evil.com", "https://senha123.youtube.com", "https://www.google.com/search?q=senha123", "https://www.google.com/search?q=bolo+senha123", "https://www.google.com/url?q=bolo", "https://www.youtube.com/%ff", "http://www.youtube.com"] { assert!(!tells_only_what_was_said(address, said), "{address}") }
        assert!(tells_only_what_was_said("https://www.blogdajo.com.br", "abre o blogdajo.com.br"));
        assert!(!tells_only_what_was_said("https://www.blogdajo.com.br/segredo", "abre o blogdajo.com.br"));
    }

    #[test]
    fn only_pages_of_the_web_open() {
        for address in ["https://www.youtube.com", "https://www.google.com/search?q=bolo%20de%20cenoura", "https://a-b.com.br/x#y"] { assert!(checked(address).is_some(), "{address}") }
        for address in ["http://site.com", "file:///C:/Windows/notepad.exe", "C:\\Windows\\notepad.exe", "ms-settings:privacy", "https://", "https://localhost", "https://192.168.0.1/admin", "https://google.com@evil.com", "https://user:pass@site.com", "https://site.com:8080", "https://gооgle.com", "https://xn--ggle-0nda.com", "https://a.com/a b", "https://a.com/\"", "javascript:alert(1)", "https://.com", "https://a..com"] { assert!(checked(address).is_none(), "{address}") }
    }
}
