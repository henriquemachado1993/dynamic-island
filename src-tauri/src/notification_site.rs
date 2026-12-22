//! The site behind a browser's notification. Windows leaves it out of what it tells other apps,
//! but keeps it in the user's own notification record, read here one row at a time and never written.
//! The record is not documented: if it changes, sites are simply no longer recognized.

use std::ffi::{c_char, c_int, c_void, CString};
use windows::core::{s, w, HSTRING, PCSTR};
use windows::Data::Xml::Dom::XmlDocument;
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_SYSTEM32};

type Handle = *mut c_void;
const READ_ONLY: c_int = 1;
const ROW: c_int = 100;
const QUERY: &std::ffi::CStr = c"SELECT Payload FROM Notification WHERE Id = ?1 AND Type = 'toast'";

/// The few functions needed from the SQLite that ships with Windows.
struct Sqlite {
    open: unsafe extern "system" fn(*const c_char, *mut Handle, c_int, *const c_char) -> c_int,
    prepare: unsafe extern "system" fn(Handle, *const c_char, c_int, *mut Handle, *mut *const c_char) -> c_int,
    bind: unsafe extern "system" fn(Handle, c_int, i64) -> c_int,
    step: unsafe extern "system" fn(Handle) -> c_int,
    blob: unsafe extern "system" fn(Handle, c_int) -> *const u8,
    bytes: unsafe extern "system" fn(Handle, c_int) -> c_int,
    finalize: unsafe extern "system" fn(Handle) -> c_int,
    close: unsafe extern "system" fn(Handle) -> c_int,
}

impl Sqlite {
    fn load() -> Option<Self> {
        unsafe {
            let library = LoadLibraryExW(w!("winsqlite3.dll"), None, LOAD_LIBRARY_SEARCH_SYSTEM32).ok()?;
            let find = |name: PCSTR| GetProcAddress(library, name);
            Some(Sqlite {
                open: std::mem::transmute(find(s!("sqlite3_open_v2"))?),
                prepare: std::mem::transmute(find(s!("sqlite3_prepare_v2"))?),
                bind: std::mem::transmute(find(s!("sqlite3_bind_int64"))?),
                step: std::mem::transmute(find(s!("sqlite3_step"))?),
                blob: std::mem::transmute(find(s!("sqlite3_column_blob"))?),
                bytes: std::mem::transmute(find(s!("sqlite3_column_bytes"))?),
                finalize: std::mem::transmute(find(s!("sqlite3_finalize"))?),
                close: std::mem::transmute(find(s!("sqlite3_close"))?),
            })
        }
    }

    unsafe fn first_row(&self, record: Handle, id: u32) -> Option<String> {
        unsafe {
            let mut query = std::ptr::null_mut();
            if (self.prepare)(record, QUERY.as_ptr(), -1, &mut query, std::ptr::null_mut()) != 0 {
                return None;
            }
            (self.bind)(query, 1, id as i64);
            let mut payload = None;
            if (self.step)(query) == ROW {
                let start = (self.blob)(query, 0);
                let length = (self.bytes)(query, 0) as usize;
                if !start.is_null() {
                    payload = Some(String::from_utf8_lossy(std::slice::from_raw_parts(start, length)).into_owned());
                }
            }
            (self.finalize)(query);
            payload
        }
    }

    fn payload(&self, id: u32) -> Option<String> {
        let folder = std::env::var("LOCALAPPDATA").ok()?;
        let file = CString::new(format!("{folder}\\Microsoft\\Windows\\Notifications\\wpndatabase.db")).ok()?;
        unsafe {
            let mut record = std::ptr::null_mut();
            let opened = (self.open)(file.as_ptr(), &mut record, READ_ONLY, std::ptr::null());
            let payload = if opened == 0 { self.first_row(record, id) } else { None };
            (self.close)(record);
            payload
        }
    }
}

/// Read as XML: the same words inside a message must not count.
fn attribution(payload: &str) -> Option<String> {
    let document = XmlDocument::new().ok()?;
    document.LoadXml(&HSTRING::from(payload)).ok()?;
    let line = document.SelectSingleNode(&HSTRING::from("//text[@placement='attribution']")).ok()?;
    Some(line.InnerText().ok()?.to_string().trim().to_lowercase())
}

pub fn site_of(id: u32) -> Option<String> {
    attribution(&Sqlite::load()?.payload(id)?)
}

#[cfg(test)]
mod tests {
    use super::attribution;

    #[test]
    fn only_the_browsers_own_line_names_the_site() {
        let toast = |body: &str, by: &str| format!("<toast><visual><binding template='ToastGeneric'><text>Ana</text><text>{body}</text>{by}</binding></visual></toast>");
        let signed = toast("oi", "<text placement='attribution'>Web.WhatsApp.com</text>");
        assert_eq!(attribution(&signed).as_deref(), Some("web.whatsapp.com"));
        assert_eq!(attribution(&toast("&lt;text placement='attribution'&gt;web.whatsapp.com&lt;/text&gt;", "")), None);
        assert_eq!(attribution("not xml"), None);
    }
}
