//! Whose a named pipe is. Any account of the computer may create a pipe with any name, so the hook checks that the one
//! it found was made by this same user before telling it anything.

use std::fs::File;
use std::os::windows::io::AsRawHandle;
use windows::core::{Owned, Result, HSTRING, PWSTR};
use windows::Win32::Foundation::{LocalFree, HANDLE, HLOCAL};
use windows::Win32::Security::Authorization::{
    ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW, GetSecurityInfo, SDDL_REVISION_1, SE_KERNEL_OBJECT,
};
use windows::Win32::Security::{GetTokenInformation, TokenUser, OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SECURITY_ATTRIBUTES, TOKEN_QUERY, TOKEN_USER};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

/// "S-1-5-21-...": how Windows writes an account.
unsafe fn written(account: PSID) -> Result<String> {
    unsafe {
        let mut text = PWSTR::null();
        ConvertSidToStringSidW(account, &mut text)?;
        let account = text.to_string().unwrap_or_default();
        LocalFree(Some(HLOCAL(text.0 as _)));
        Ok(account)
    }
}

fn this_user() -> Result<String> {
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token)?;
        let token = Owned::new(token);
        // The account comes in the same block, after what points to it. Numbers of 64 bits keep it aligned.
        let (mut room, mut size) = ([0u64; 32], 0);
        GetTokenInformation(*token, TokenUser, Some(room.as_mut_ptr() as _), std::mem::size_of_val(&room) as u32, &mut size)?;
        written((*(room.as_ptr() as *const TOKEN_USER)).User.Sid)
    }
}

fn owner_of(opened: &File) -> Result<String> {
    unsafe {
        let (mut owner, mut description) = (PSID::default(), PSECURITY_DESCRIPTOR::default());
        GetSecurityInfo(HANDLE(opened.as_raw_handle()), SE_KERNEL_OBJECT, OWNER_SECURITY_INFORMATION, Some(&mut owner), None, None, None, Some(&mut description)).ok()?;
        let account = written(owner);
        LocalFree(Some(HLOCAL(description.0)));
        account
    }
}

/// False also when it cannot be known.
pub fn is_from_this_user(opened: &File) -> bool {
    owner_of(opened).is_ok_and(|owner| this_user().is_ok_and(|user| user == owner))
}

/// Makes what is created with it belong to this user, and leaves every other account out.
pub struct OnlyThisUser(PSECURITY_DESCRIPTOR);

impl OnlyThisUser {
    pub fn new() -> Result<Self> {
        let user = this_user()?;
        let mut description = PSECURITY_DESCRIPTOR::default();
        unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(&HSTRING::from(format!("O:{user}D:P(A;;GA;;;{user})")), SDDL_REVISION_1, &mut description, None)? };
        Ok(OnlyThisUser(description))
    }

    pub fn attributes(&self) -> SECURITY_ATTRIBUTES {
        SECURITY_ATTRIBUTES { nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: self.0 .0, bInheritHandle: false.into() }
    }
}

impl Drop for OnlyThisUser {
    fn drop(&mut self) {
        unsafe { LocalFree(Some(HLOCAL(self.0 .0))) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_belongs_to_another_account_is_told_apart() {
        let windows = std::env::var("WINDIR").unwrap();
        assert!(!is_from_this_user(&File::open(format!("{windows}\\explorer.exe")).unwrap()));
    }
}
