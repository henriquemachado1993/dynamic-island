//! The API keys of the user, in the Credential Manager of Windows and nowhere else. A key goes in from the page and
//! never comes back to it: only the file of its AI reads it.

use windows::core::{HSTRING, PWSTR};
use windows::Win32::Security::Credentials::{CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC};

const SHORTEST: usize = 20;
const LONGEST: usize = 400;

/// What the Credential Manager shows. A copy being tried keeps its own apart, and so do the tests, except when whoever
/// owns the key lets them use it (RICK_REAL_KEYS).
fn name_of(id: &str) -> HSTRING {
    let is_trial = (cfg!(test) && std::env::var_os("RICK_REAL_KEYS").is_none()) || (cfg!(debug_assertions) && std::env::var_os("ISLAND_TEST_HOME").is_some());
    HSTRING::from(format!("dynamic-island-rick{}:{id}", if is_trial { "-trial" } else { "" }))
}

/// Pasted text often brings spaces and quotes. Whatever else is odd is not a key.
fn cleaned(key: &str) -> Option<&str> {
    let key = key.trim().trim_matches(['"', '\'']);
    ((SHORTEST..=LONGEST).contains(&key.len()) && key.bytes().all(|byte| byte.is_ascii_graphic())).then_some(key)
}

pub fn keep(id: &str, key: &str) -> bool {
    let Some(key) = cleaned(key) else { return false };
    let (mut name, mut secret) = (name_of(id).to_vec(), key.as_bytes().to_vec());
    name.push(0);
    let credential = CREDENTIALW { Type: CRED_TYPE_GENERIC, TargetName: PWSTR(name.as_mut_ptr()), CredentialBlobSize: secret.len() as u32, CredentialBlob: secret.as_mut_ptr(), Persist: CRED_PERSIST_LOCAL_MACHINE, ..Default::default() };
    unsafe { CredWriteW(&credential, 0) }.is_ok()
}

pub fn read(id: &str) -> Option<String> {
    let mut found = std::ptr::null_mut();
    unsafe {
        CredReadW(&name_of(id), CRED_TYPE_GENERIC, None, &mut found).ok()?;
        let secret = std::slice::from_raw_parts((*found).CredentialBlob, (*found).CredentialBlobSize as usize);
        let key = String::from_utf8(secret.to_vec()).ok();
        CredFree(found as _);
        key
    }
}

/// Also right when there was none.
pub fn forget(id: &str) -> bool {
    let _ = unsafe { CredDeleteW(&name_of(id), CRED_TYPE_GENERIC, None) };
    read(id).is_none()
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
