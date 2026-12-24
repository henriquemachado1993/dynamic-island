//! The API keys of the user, in the Credential Manager of Windows and nowhere else. A key goes in from the page and
//! never comes back to it: only the file of its AI reads it.

use windows::core::{HSTRING, PCWSTR, PWSTR};
use std::sync::{Mutex, MutexGuard, PoisonError};
use windows::Win32::Security::Credentials::{CredDeleteW, CredEnumerateW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC};

const SHORTEST: usize = 20;
const LONGEST: usize = 400;

/// What the Credential Manager shows. A copy being tried keeps its own apart, and so do the tests, except when whoever
/// owns the key lets them use it (RICK_REAL_KEYS).
fn name_of(id: &str) -> HSTRING { HSTRING::from(shown_name(id)) }
fn shown_name(id: &str) -> String {
    let is_trial = (cfg!(test) && std::env::var_os("RICK_REAL_KEYS").is_none()) || (cfg!(debug_assertions) && std::env::var_os("ISLAND_TEST_HOME").is_some());
    format!("dynamic-island-rick{}:{id}", if is_trial { "-trial" } else { "" })
}

/// Pasted text often brings spaces and quotes. Whatever else is odd is not a key.
fn cleaned(key: &str) -> Option<&str> {
    let key = key.trim().trim_matches(['"', '\'']);
    ((SHORTEST..=LONGEST).contains(&key.len()) && key.bytes().all(|byte| byte.is_ascii_graphic())).then_some(key)
}

pub fn keep(id: &str, key: &str) -> bool {
    cleaned(key).is_some_and(|key| write(id, key.as_bytes()))
}
fn write(id: &str, secret: &[u8]) -> bool {
    let (mut name, mut secret) = (name_of(id).to_vec(), secret.to_vec());
    name.push(0);
    let credential = CREDENTIALW { Type: CRED_TYPE_GENERIC, TargetName: PWSTR(name.as_mut_ptr()), CredentialBlobSize: secret.len() as u32, CredentialBlob: secret.as_mut_ptr(), Persist: CRED_PERSIST_LOCAL_MACHINE, ..Default::default() };
    let _alone = alone();
    unsafe { CredWriteW(&credential, 0) }.is_ok()
}

pub fn read(id: &str) -> Option<String> { String::from_utf8(read_bytes(id)?).ok() }
/// Two writings at the same moment, even under different names, and Windows may lose one of them: one at a time.
fn alone() -> MutexGuard<'static, ()> {
    static WRITING: Mutex<()> = Mutex::new(());
    WRITING.lock().unwrap_or_else(PoisonError::into_inner)
}
fn read_bytes(id: &str) -> Option<Vec<u8>> {
    let mut found = std::ptr::null_mut();
    let _alone = alone();
    unsafe {
        CredReadW(&name_of(id), CRED_TYPE_GENERIC, None, &mut found).ok()?;
        let secret = std::slice::from_raw_parts((*found).CredentialBlob, (*found).CredentialBlobSize as usize);
        let secret = secret.to_vec();
        CredFree(found as _);
        Some(secret)
    }
}

/// Also right when there was none.
pub fn forget(id: &str) -> bool {
    { let _alone = alone(); let _ = unsafe { CredDeleteW(&name_of(id), CRED_TYPE_GENERIC, None) }; }
    read_bytes(id).is_none()
}

/* ---------- longer than Windows takes at once ---------- */

/// Windows keeps no more than 2560 bytes under a name.
const PIECE: usize = 2400;
const MOST_PIECES: usize = 20;
fn piece_of(id: &str, number: usize) -> String { format!("{id}/{number}") }
pub fn keep_text(id: &str, text: &str) -> bool {
    forget_text(id);
    let pieces: Vec<_> = text.as_bytes().chunks(PIECE).collect();
    let is_kept = !pieces.is_empty() && pieces.len() <= MOST_PIECES && pieces.iter().enumerate().all(|(number, piece)| write(&piece_of(id, number), piece));
    // Half of a sign-in opens nothing.
    if !is_kept { forget_text(id); }
    is_kept
}
pub fn read_text(id: &str) -> Option<String> {
    let whole: Vec<u8> = (0..MOST_PIECES).map_while(|number| read_bytes(&piece_of(id, number))).flatten().collect();
    String::from_utf8(whole).ok().filter(|text| !text.is_empty())
}
pub fn forget_text(id: &str) -> bool { (0..MOST_PIECES).all(|number| forget(&piece_of(id, number))) }

/// The ids of the texts that start like this.
pub fn kept_under(start: &str) -> Vec<String> {
    let (mut count, mut found) = (0, std::ptr::null_mut());
    let (filter, before) = (HSTRING::from(shown_name(&format!("{start}*"))), shown_name(""));
    let _alone = alone();
    let mut ids: Vec<String> = unsafe {
        if CredEnumerateW(PCWSTR(filter.as_ptr()), None, &mut count, &mut found).is_err() { return vec![] }
        let names = std::slice::from_raw_parts(found, count as usize).iter().filter_map(|one| (**one).TargetName.to_string().ok()).collect::<Vec<_>>();
        CredFree(found as _);
        names.iter().filter_map(|name| Some(name.strip_prefix(&before)?.rsplit_once('/')?.0.to_string())).collect()
    };
    ids.sort();
    ids.dedup();
    ids
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_key_is_kept_and_forgotten() {
        let id = format!("test-{}", std::process::id());
        assert_eq!(read(&id), None);
        assert!(keep(&id, "  \"made-up-key-for-this-test\"\n"));
        assert_eq!(read(&id).as_deref(), Some("made-up-key-for-this-test"));
        assert!(forget(&id) && forget(&id));
        assert_eq!(read(&id), None);
    }

    #[test]
    fn what_is_not_a_key_is_refused() {
        for text in ["", "short", "two words that are long enough", "ação-ação-ação-ação-ação", &"a".repeat(LONGEST + 1)] { assert!(!keep("never", text), "{text}") }
    }
}
