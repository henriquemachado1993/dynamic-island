//! Every drive with a letter: how much is free, and which ones can be taken out.

use crate::device_tree::{id_of, locate, parent, split_texts};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::Duration;
use windows::core::{Owned, HSTRING, PCWSTR};
use windows::Win32::Devices::DeviceAndDriverInstallation::{
    CM_Get_Device_Interface_ListW, CM_Get_Device_Interface_List_SizeW, CM_Get_Device_Interface_PropertyW, CM_Request_Device_EjectW,
    CM_GET_DEVICE_INTERFACE_LIST_PRESENT, CR_REMOVE_VETOED, CR_SUCCESS, PNP_VETO_TYPE,
};
use windows::Win32::Devices::Properties::{DEVPKEY_Device_InstanceId, DEVPROPTYPE};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Storage::FileSystem::{
    BusTypeMmc, BusTypeSd, BusTypeUsb, CreateFileW, GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW, FILE_FLAGS_AND_ATTRIBUTES,
    FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
};
use windows::Win32::System::Diagnostics::Debug::{SetThreadErrorMode, SEM_FAILCRITICALERRORS};
use windows::Win32::System::Ioctl::{
    PropertyStandardQuery, StorageDeviceProperty, GUID_DEVINTERFACE_DISK, IOCTL_STORAGE_GET_DEVICE_NUMBER, IOCTL_STORAGE_QUERY_PROPERTY, STORAGE_DEVICE_DESCRIPTOR,
    STORAGE_DEVICE_NUMBER, STORAGE_PROPERTY_QUERY,
};
use windows::Win32::System::IO::DeviceIoControl;

/// Kinds of drive, as `GetDriveTypeW` tells them.
const REMOVABLE: u32 = 2;
const FIXED: u32 = 3;
const NETWORK: u32 = 4;
/// One that is out of reach takes many seconds to say so.
const NETWORK_PATIENCE: Duration = Duration::from_millis(1500);

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Drive {
    letter: String,
    /// The name the user gave it, or empty.
    name: String,
    free: u64,
    total: u64,
    /// "internal", "external" or "network".
    place: &'static str,
    /// The USB device it lives in, as in the list of devices. Empty for the others.
    pub device: String,
}

pub fn is_letter(text: &str) -> bool {
    matches!(text.as_bytes(), [letter, b':'] if letter.is_ascii_uppercase())
}

fn letters() -> Vec<String> {
    let present = unsafe { GetLogicalDrives() };
    (0..26u8).filter(|bit| present >> bit & 1 == 1).map(|bit| format!("{}:", (b'A' + bit) as char)).collect()
}

/// Opened without asking to read: enough for questions, and it needs no permission.
fn open(path: &str) -> Option<Owned<HANDLE>> {
    unsafe {
        let handle = CreateFileW(&HSTRING::from(path), 0, FILE_SHARE_READ | FILE_SHARE_WRITE, None, OPEN_EXISTING, FILE_FLAGS_AND_ATTRIBUTES(0), None).ok()?;
        Some(Owned::new(handle))
    }
}

fn disk_number(path: &str) -> Option<u32> {
    let handle = open(path)?;
    let (mut number, mut size) = (STORAGE_DEVICE_NUMBER::default(), 0);
    unsafe {
        DeviceIoControl(*handle, IOCTL_STORAGE_GET_DEVICE_NUMBER, None, 0, Some(&mut number as *mut _ as _), std::mem::size_of_val(&number) as u32, Some(&mut size), None).ok()?;
    }
    Some(number.DeviceNumber)
}

/// An external hard disk calls itself fixed, so what tells it apart is the way it is connected.
fn is_external(letter: &str) -> bool {
    let Some(handle) = open(&format!("\\\\.\\{letter}")) else { return false };
    let query = STORAGE_PROPERTY_QUERY { PropertyId: StorageDeviceProperty, QueryType: PropertyStandardQuery, ..Default::default() };
    // The description is followed by texts that are of no use here.
    #[repr(C)]
    struct Answer { description: STORAGE_DEVICE_DESCRIPTOR, rest: [u8; 1024] }
    let mut answer: Answer = unsafe { std::mem::zeroed() };
    let mut size = 0;
    let asked = unsafe {
        DeviceIoControl(*handle, IOCTL_STORAGE_QUERY_PROPERTY, Some(&query as *const _ as _), std::mem::size_of_val(&query) as u32, Some(&mut answer as *mut _ as _), std::mem::size_of_val(&answer) as u32, Some(&mut size), None)
    };
    asked.is_ok() && [BusTypeUsb, BusTypeSd, BusTypeMmc].contains(&answer.description.BusType)
}

/// Every disk Windows knows: its path and the device behind it.
fn disks() -> Vec<(String, String)> {
    unsafe {
        let mut size = 0;
        if CM_Get_Device_Interface_List_SizeW(&mut size, &GUID_DEVINTERFACE_DISK, PCWSTR::null(), CM_GET_DEVICE_INTERFACE_LIST_PRESENT) != CR_SUCCESS {
            return vec![];
        }
        let mut paths = vec![0u16; size as usize];
        if CM_Get_Device_Interface_ListW(&GUID_DEVINTERFACE_DISK, PCWSTR::null(), &mut paths, CM_GET_DEVICE_INTERFACE_LIST_PRESENT) != CR_SUCCESS {
            return vec![];
        }
        split_texts(&paths).into_iter().filter_map(|path| device_behind(&path).map(|device| (path, device))).collect()
    }
}

fn device_behind(path: &str) -> Option<String> {
    let (mut kind, mut data) = (DEVPROPTYPE::default(), [0u8; 1024]);
    let mut size = data.len() as u32;
    let read = unsafe { CM_Get_Device_Interface_PropertyW(&HSTRING::from(path), &DEVPKEY_Device_InstanceId, &mut kind, Some(data.as_mut_ptr()), &mut size, 0) };
    (read == CR_SUCCESS).then(|| crate::device_tree::text(data[..size as usize].to_vec()))
}

/// The USB device that holds this drive. None for the ones inside the computer.
fn usb_device(letter: &str) -> Option<u32> {
    let number = disk_number(&format!("\\\\.\\{letter}"))?;
    let (_, disk) = disks().into_iter().find(|(path, _)| disk_number(path) == Some(number))?;
    let above = parent(locate(&disk)?)?;
    id_of(above).to_uppercase().starts_with("USB\\").then_some(above)
}

fn space(letter: &str) -> Option<(u64, u64)> {
    let (mut free, mut total) = (0, 0);
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(format!("{letter}\\")), None, Some(&mut total), Some(&mut free)) }.ok()?;
    (total > 0).then_some((free, total))
}

fn volume_name(letter: &str) -> String {
    let mut name = [0u16; 261];
    let _ = unsafe { GetVolumeInformationW(&HSTRING::from(format!("{letter}\\")), Some(&mut name), None, None, None, None) };
    split_texts(&name).into_iter().next().unwrap_or_default()
}

/// None for one with nothing inside, such as an empty card reader.
fn read_drive(letter: String, place: &'static str) -> Option<Drive> {
    let (free, total) = space(&letter)?;
    let external = place != "network" && is_external(&letter);
    let device = if external { usb_device(&letter).map(id_of).unwrap_or_default().to_uppercase() } else { String::new() };
    Some(Drive { name: volume_name(&letter), free, total, place: if external { "external" } else { place }, device, letter })
}

/// Read aside, with a time limit. While one reading is stuck, no other starts.
fn network_drives(letters: Vec<String>) -> Vec<Drive> {
    static STUCK: AtomicBool = AtomicBool::new(false);
    if letters.is_empty() || STUCK.swap(true, Ordering::AcqRel) {
        return vec![];
    }
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let found = letters.into_iter().filter_map(|letter| read_drive(letter, "network")).collect();
        STUCK.store(false, Ordering::Release);
        let _ = tx.send(found);
    });
    rx.recv_timeout(NETWORK_PATIENCE).unwrap_or_default()
}

/// The ones inside the computer: letter, free and total. The others may be asleep, or far.
pub fn inside() -> Vec<(String, u64, u64)> {
    let is_fixed = |letter: &String| unsafe { GetDriveTypeW(&HSTRING::from(format!("{letter}\\"))) } == FIXED;
    letters().into_iter().filter(is_fixed).filter(|letter| !is_external(letter)).filter_map(|letter| space(&letter).map(|(free, total)| (letter, free, total))).collect()
}

pub fn read() -> Vec<Drive> {
    // Without this Windows may ask for a disk in an empty reader.
    unsafe {
        let _ = SetThreadErrorMode(SEM_FAILCRITICALERRORS, None);
    }
    let kind_of = |letter: &String| unsafe { GetDriveTypeW(&HSTRING::from(format!("{letter}\\"))) };
    let (far, near): (Vec<_>, Vec<_>) = letters().into_iter().partition(|letter| kind_of(letter) == NETWORK);
    let mut found: Vec<Drive> = near.into_iter().filter(|letter| [REMOVABLE, FIXED].contains(&kind_of(letter))).filter_map(|letter| read_drive(letter, "internal")).collect();
    found.extend(network_drives(far));
    found
}

/// Only what is connected by USB: a disk inside the computer is never let go.
pub fn eject(letter: &str) -> &'static str {
    let Some(device) = is_letter(letter).then(|| usb_device(letter)).flatten() else { return "failed" };
    let (mut reason, mut name) = (PNP_VETO_TYPE::default(), [0u16; 260]);
    match unsafe { CM_Request_Device_EjectW(device, Some(&mut reason), Some(&mut name), 0) } {
        CR_SUCCESS => "done",
        CR_REMOVE_VETOED => "busy",
        _ => "failed",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_drive_letter_is_accepted() {
        assert!(is_letter("C:"));
        for text in ["", "C", "c:", "C:\\", "CC:", "\\\\server", "é:"] {
            assert!(!is_letter(text), "{text}");
        }
    }

    #[test]
    fn the_windows_drive_is_inside_and_cannot_be_ejected() {
        let system = std::env::var("SystemDrive").unwrap();
        let drive = read().into_iter().find(|drive| drive.letter == system).unwrap();
        assert!(drive.total > drive.free && drive.place == "internal" && drive.device.is_empty());
        assert_eq!(eject(&system), "failed");
    }
}
