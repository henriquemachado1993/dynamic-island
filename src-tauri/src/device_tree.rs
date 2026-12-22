//! Reading the tree of devices Windows keeps, without asking anything of the devices themselves.

use windows::core::{GUID, HSTRING, PCWSTR};
use windows::Win32::Devices::DeviceAndDriverInstallation::{
    CM_Get_Child, CM_Get_DevNode_PropertyW, CM_Get_Device_IDW, CM_Get_Device_ID_ListW, CM_Get_Device_ID_List_SizeW, CM_Get_Parent, CM_Get_Sibling,
    CM_Locate_DevNodeW, CM_GETIDLIST_FILTER_ENUMERATOR, CM_GETIDLIST_FILTER_PRESENT, CM_LOCATE_DEVNODE_FLAGS, CM_LOCATE_DEVNODE_NORMAL, CR_SUCCESS,
};
use windows::Win32::Devices::Properties::DEVPROPTYPE;
use windows::Win32::Foundation::DEVPROPKEY;

pub const fn key(fmtid: u128, pid: u32) -> DEVPROPKEY {
    DEVPROPKEY { fmtid: GUID::from_u128(fmtid), pid }
}

pub fn property(node: u32, key: &DEVPROPKEY) -> Option<Vec<u8>> {
    let mut data = [0u8; 4096];
    let (mut kind, mut size) = (DEVPROPTYPE::default(), data.len() as u32);
    let read = unsafe { CM_Get_DevNode_PropertyW(node, key, &mut kind, Some(data.as_mut_ptr()), &mut size, 0) };
    (read == CR_SUCCESS && size > 0).then(|| data[..size as usize].to_vec())
}

fn wide(data: &[u8]) -> Vec<u16> {
    data.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect()
}

/// Texts ended by a zero, one after the other.
pub fn split_texts(wide: &[u16]) -> Vec<String> {
    wide.split(|&c| c == 0).filter(|text| !text.is_empty()).map(String::from_utf16_lossy).collect()
}

pub fn text(data: Vec<u8>) -> String {
    split_texts(&wide(&data)).into_iter().next().unwrap_or_default()
}

pub fn text_of(node: u32, key: &DEVPROPKEY) -> String {
    property(node, key).map(text).unwrap_or_default()
}

pub fn texts_of(node: u32, key: &DEVPROPKEY) -> Vec<String> {
    property(node, key).map(|data| split_texts(&wide(&data))).unwrap_or_default()
}

/// The devices of one bus, such as "USB". `filter` adds to the search; `PRESENT` leaves out what is not connected.
pub fn ids(enumerator: &str, filter: u32) -> Vec<String> {
    let (enumerator, flags) = (HSTRING::from(enumerator), CM_GETIDLIST_FILTER_ENUMERATOR | filter);
    let mut size = 0;
    unsafe {
        if CM_Get_Device_ID_List_SizeW(&mut size, &enumerator, flags) != CR_SUCCESS || size == 0 {
            return vec![];
        }
        let mut buffer = vec![0u16; size as usize];
        if CM_Get_Device_ID_ListW(&enumerator, &mut buffer, flags) != CR_SUCCESS {
            return vec![];
        }
        split_texts(&buffer)
    }
}

pub fn present_ids(enumerator: &str) -> Vec<String> {
    ids(enumerator, CM_GETIDLIST_FILTER_PRESENT)
}

pub fn locate_as(id: &str, how: CM_LOCATE_DEVNODE_FLAGS) -> Option<u32> {
    let (mut node, id) = (0, HSTRING::from(id));
    (unsafe { CM_Locate_DevNodeW(&mut node, PCWSTR(id.as_ptr()), how) } == CR_SUCCESS).then_some(node)
}

pub fn locate(id: &str) -> Option<u32> {
    locate_as(id, CM_LOCATE_DEVNODE_NORMAL)
}

pub fn id_of(node: u32) -> String {
    let mut buffer = [0u16; 512];
    unsafe { CM_Get_Device_IDW(node, &mut buffer, 0) };
    split_texts(&buffer).into_iter().next().unwrap_or_default()
}

pub fn parent(node: u32) -> Option<u32> {
    let mut above = 0;
    (unsafe { CM_Get_Parent(&mut above, node, 0) } == CR_SUCCESS).then_some(above)
}

pub fn children(node: u32) -> Vec<u32> {
    let mut found = vec![];
    let mut next = 0;
    unsafe {
        let mut read = CM_Get_Child(&mut next, node, 0);
        while read == CR_SUCCESS {
            found.push(next);
            read = CM_Get_Sibling(&mut next, next, 0);
        }
    }
    found
}
