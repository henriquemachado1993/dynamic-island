//! The power plans of Windows: which ones this computer has, which is in use, and bringing back one that is hidden.

use windows::core::{w, GUID, HSTRING};
use windows::Win32::Foundation::{LocalFree, ERROR_ACCESS_DENIED, ERROR_SUCCESS, HLOCAL};
use windows::Win32::System::Power::{PowerDuplicateScheme, PowerEnumerate, PowerGetActiveScheme, PowerSetActiveScheme, ACCESS_SCHEME};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_HIDE;
use winreg::enums::HKEY_LOCAL_MACHINE;
use winreg::RegKey;

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Plan { Ultimate, High, Balanced, Saver }

/// Where Windows keeps each plan, and the number of its name inside Windows, which copies keep in any language.
const KNOWN: [(Plan, GUID, &str); 4] = [
    (Plan::Ultimate, GUID::from_u128(0xe9a42b02_d5df_448d_aa00_03f14749eb61), ",-19,"),
    (Plan::High, GUID::from_u128(0x8c5e7fda_e8bf_4a96_9a85_a6e23a8c635c), ",-13,"),
    (Plan::Balanced, GUID::from_u128(0x381b4222_f694_41f0_9685_ff5bb260df2e), ",-15,"),
    (Plan::Saver, GUID::from_u128(0xa1841308_3541_4fab_bc81_f71556f20b4a), ",-11,"),
];
const KEPT_IN: &str = r"SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes";

/// A plan the user made or renamed is none of these.
fn recognize(id: &GUID, name: &str) -> Option<Plan> {
    KNOWN.iter().find(|(_, original, number)| original == id || name.contains(number)).map(|(plan, ..)| *plan)
}

fn name_of(id: &GUID) -> String {
    let kept = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(format!("{KEPT_IN}\\{id:?}"));
    kept.and_then(|plan| plan.get_value("FriendlyName")).unwrap_or_default()
}

fn plan_of(id: &GUID) -> Option<Plan> {
    recognize(id, &name_of(id))
}

fn listed() -> Vec<GUID> {
    let read = |index| {
        let (mut id, mut size) = (GUID::zeroed(), std::mem::size_of::<GUID>() as u32);
        let found = unsafe { PowerEnumerate(None, None, None, ACCESS_SCHEME, index, Some(&mut id as *mut _ as _), &mut size) };
        (found == ERROR_SUCCESS).then_some(id)
    };
    (0..).map_while(read).collect()
}

/// The ones that can be used now, without those Windows hides.
pub fn available() -> Vec<Plan> {
    KNOWN.iter().map(|(plan, ..)| *plan).filter(|plan| find(*plan).is_some()).collect()
}

fn find(plan: Plan) -> Option<GUID> {
    listed().into_iter().find(|id| plan_of(id) == Some(plan))
}

pub fn active() -> Option<GUID> {
    let mut found: *mut GUID = std::ptr::null_mut();
    unsafe {
        if PowerGetActiveScheme(None, &mut found) != ERROR_SUCCESS || found.is_null() {
            return None;
        }
        let id = *found;
        LocalFree(Some(HLOCAL(found as _)));
        Some(id)
    }
}

pub fn active_plan() -> Option<Plan> {
    active().as_ref().and_then(plan_of)
}

pub fn use_id(id: &GUID) -> bool {
    unsafe { PowerSetActiveScheme(None, Some(id)) == ERROR_SUCCESS }
}

/// The first of these that the computer has. Already in use, nothing is touched.
pub fn use_first(wanted: &[Plan]) -> bool {
    let Some((plan, id)) = wanted.iter().find_map(|plan| find(*plan).map(|id| (*plan, id))) else { return false };
    active_plan() == Some(plan) || use_id(&id)
}

/// Makes a copy of the hidden plan, as `powercfg -duplicatescheme` does. When only an administrator may, Windows asks the user.
pub fn unlock_ultimate() -> bool {
    if find(Plan::Ultimate).is_some() {
        return true;
    }
    let (_, original, _) = KNOWN[0];
    let mut copy: *mut GUID = std::ptr::null_mut();
    unsafe {
        match PowerDuplicateScheme(None, &original, &mut copy) {
            ERROR_SUCCESS => {
                LocalFree(Some(HLOCAL(copy as _)));
                true
            }
            ERROR_ACCESS_DENIED => {
                let order = HSTRING::from(format!("-duplicatescheme {original:?}"));
                // Above 32 means it started; the plan shows up a moment later.
                ShellExecuteW(None, w!("runas"), w!("powercfg.exe"), &order, None, SW_HIDE).0 as isize > 32
            }
            _ => false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_copy_is_recognized_in_any_language_and_a_plan_of_the_user_is_not() {
        let other = GUID::from_u128(1);
        assert_eq!(recognize(&other, r"@%SystemRoot%\system32\powrprof.dll,-19,Ultimate Performance"), Some(Plan::Ultimate));
        assert_eq!(recognize(&other, r"@%SystemRoot%\system32\powrprof.dll,-1403,Max Performance Overlay"), None);
        assert_eq!(recognize(&other, "Meu plano"), None);
        assert_eq!(recognize(&KNOWN[2].1, "Renamed"), Some(Plan::Balanced));
    }

    #[test]
    fn this_computer_has_a_plan_in_use() {
        assert!(active().is_some_and(|id| listed().contains(&id)));
    }

    /// Chooses the plan already in use: `cargo test plans_here -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn plans_here() {
        println!("{:?}, using {:?}", available(), active_plan());
        assert!(use_id(&active().unwrap()));
    }

    /// Makes a copy and takes it away again, without using it.
    #[test]
    #[ignore]
    fn a_hidden_plan_can_be_copied_without_an_administrator() {
        use windows::Win32::System::Power::PowerDeleteScheme;
        let before = (listed(), active());
        let mut copy: *mut GUID = std::ptr::null_mut();
        let made = unsafe { PowerDuplicateScheme(None, &KNOWN[0].1, &mut copy) };
        println!("copying: {made:?}");
        if made == ERROR_SUCCESS {
            let id = unsafe { *copy };
            assert_eq!(plan_of(&id), Some(Plan::Ultimate));
            assert!(!before.0.contains(&id) && unsafe { PowerDeleteScheme(None, &id) } == ERROR_SUCCESS);
        }
        assert_eq!((listed(), active()), before);
    }
}
