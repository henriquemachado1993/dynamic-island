//! How much of a file has come through Delivery Optimization, the part of Windows that winget downloads with. winget
//! itself says nothing of it when nobody sees its window, and the file on the disk jumps from empty to whole.

use windows::core::{interface, IUnknown, IUnknown_Vtbl, Interface, Result, GUID, HRESULT, HSTRING, PCWSTR};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IEnumUnknown, CLSCTX_LOCAL_SERVER, COINIT_MULTITHREADED};

/// From `deliveryoptimization.h`, which the crate of Windows does not bring. What is not used keeps its place in the table.
#[interface("400e2d4a-1431-4c1a-a748-39ca472cfdb1")]
unsafe trait IDOManager: IUnknown {
    fn create_download(&self) -> HRESULT;
    fn enum_downloads(&self, only: *const Only, found: *mut Option<IEnumUnknown>) -> HRESULT;
}
#[interface("fbbd7fc0-c147-4727-a38d-827ef071ee77")]
unsafe trait IDODownload: IUnknown {
    fn start(&self) -> HRESULT;
    fn pause(&self) -> HRESULT;
    fn abort(&self) -> HRESULT;
    fn finalize(&self) -> HRESULT;
    fn get_status(&self, status: *mut Status) -> HRESULT;
}
const DELIVERY_OPTIMIZATION: GUID = GUID::from_u128(0x5b99fa76_721c_423c_adac_56d03c8a8007);

#[repr(C)]
struct Only { property: i32, value: PCWSTR }
const BY_ADDRESS: i32 = 1;
#[repr(C)]
#[derive(Default)]
struct Status { total: u64, done: u64, state: i32, error: i32, more: i32 }

fn download_of(address: &str) -> Result<Option<IDODownload>> {
    let address = HSTRING::from(address);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let manager: IDOManager = CoCreateInstance(&DELIVERY_OPTIMIZATION, None, CLSCTX_LOCAL_SERVER)?;
        let mut found = None;
        manager.enum_downloads(&Only { property: BY_ADDRESS, value: PCWSTR(address.as_ptr()) }, &mut found).ok()?;
        let Some(found) = found else { return Ok(None) };
        let (mut first, mut count) = ([None], 0);
        found.Next(&mut first, Some(&mut count)).ok()?;
        first[0].take().map(|download| download.cast()).transpose()
    }
}

#[derive(serde::Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Arrived { pub done: u64, pub total: u64 }

/// None when Windows does not know it: winget has another way of downloading, and uses it when this one fails.
pub fn arrived(address: &str) -> Option<Arrived> {
    let download = download_of(address).ok()??;
    let mut status = Status::default();
    unsafe { download.get_status(&mut status) }.ok().ok()?;
    // The size of a file that has not begun to come is unknown, or all the bits there are.
    (status.total > 0 && status.total < u64::MAX / 2).then_some(Arrived { done: status.done.min(status.total), total: status.total })
}

/// Ending winget does not end what Windows downloads for it.
pub fn abandon(address: &str) {
    if let Ok(Some(download)) = download_of(address) { let _ = unsafe { download.abort() }; }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_windows_is_not_downloading_has_no_size() {
        assert_eq!(arrived("https://localhost/nothing-of-this-name"), None);
    }

    /// While something is downloaded: `ADDRESS=https://... cargo test shows_what_arrived -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn shows_what_arrived() {
        let address = std::env::var("ADDRESS").unwrap();
        for at in 0..30 { println!("{:?} {:?}", download_of(&address).map(|found| found.is_some()), arrived(&address)); std::thread::sleep(std::time::Duration::from_millis(300)); if at == 18 && std::env::var_os("ABANDON").is_some() { abandon(&address); println!("abandoned") } }
    }
}
