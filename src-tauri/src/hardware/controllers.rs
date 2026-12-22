//! The battery of game controllers that Windows does not list with the other Bluetooth batteries.
//! Xbox ones answer through XInput; for PlayStation ones it is in what the controller sends all the time.

use crate::device_tree::{present_ids, split_texts};
use windows::core::{Owned, GUID, HSTRING};
use windows::Win32::Devices::DeviceAndDriverInstallation::{
    CM_Get_Device_Interface_ListW, CM_Get_Device_Interface_List_SizeW, CM_GET_DEVICE_INTERFACE_LIST_PRESENT, CR_SUCCESS,
};
use windows::Win32::Foundation::GENERIC_READ;
use windows::Win32::Storage::FileSystem::{CreateFileW, ReadFile, FILE_FLAG_OVERLAPPED, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING};
use windows::Win32::System::Threading::CreateEventW;
use windows::Win32::System::IO::{CancelIoEx, GetOverlappedResultEx, OVERLAPPED};
use windows::Win32::UI::Input::XboxController::{
    XInputGetBatteryInformation, BATTERY_DEVTYPE_GAMEPAD, BATTERY_LEVEL, BATTERY_LEVEL_EMPTY, BATTERY_LEVEL_LOW, BATTERY_LEVEL_MEDIUM, BATTERY_TYPE_ALKALINE, BATTERY_TYPE_NIMH,
    XINPUT_BATTERY_INFORMATION,
};

const HID_INTERFACE: GUID = GUID::from_u128(0x4d1e55b2_f16f_11cf_88cb_001111000030);
const PATIENCE_MS: u32 = 400;

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Controller {
    id: String,
    name: &'static str,
    bluetooth: bool,
    /// Percent, when the controller tells it.
    battery: Option<u8>,
    /// "empty", "low", "medium" or "full": all that Xbox controllers tell.
    level: Option<&'static str>,
    charging: bool,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Model { DualSense, DualShock4 }

/// Over Bluetooth the maker is written "VID&0002054C".
fn model(id: &str) -> Option<(Model, &'static str)> {
    if !id.contains("054C") {
        return None;
    }
    let is = |product: &str| id.contains(&format!("PID_{product}")) || id.contains(&format!("PID&{product}"));
    match () {
        _ if is("0CE6") => Some((Model::DualSense, "DualSense")),
        _ if is("0DF2") => Some((Model::DualSense, "DualSense Edge")),
        _ if is("05C4") || is("09CC") => Some((Model::DualShock4, "DualShock 4")),
        _ => None,
    }
}

/// Percent and whether it charges. Each step is a tenth, and the middle of it is told.
fn battery_in(model: Model, report: &[u8]) -> Option<(u8, bool)> {
    let percent = |steps: u8| (steps * 10 + 5).min(100);
    match (model, *report.first()?) {
        // The same number over Bluetooth is a short report without the battery.
        (Model::DualSense, 0x01) if report.len() >= 64 => dualsense(*report.get(53)?, percent),
        (Model::DualSense, 0x31) => dualsense(*report.get(54)?, percent),
        (Model::DualShock4, 0x01) if report.len() >= 64 => dualshock(*report.get(30)?, percent),
        (Model::DualShock4, 0x11) => dualshock(*report.get(32)?, percent),
        _ => None,
    }
}

fn dualsense(status: u8, percent: impl Fn(u8) -> u8) -> Option<(u8, bool)> {
    match status >> 4 {
        0 => Some((percent(status & 0x0f), false)),
        1 => Some((percent(status & 0x0f), true)),
        2 => Some((100, true)),
        // Too hot, too cold or a fault.
        _ => None,
    }
}

fn dualshock(status: u8, percent: impl Fn(u8) -> u8) -> Option<(u8, bool)> {
    let (steps, plugged) = (status & 0x0f, status & 0x10 != 0);
    match steps {
        0..=9 => Some((percent(steps), plugged)),
        10 | 11 => Some((100, plugged)),
        _ => None,
    }
}

/// One report, shared with the game that may be reading it too.
fn read_report(path: &str) -> Option<Vec<u8>> {
    unsafe {
        let file = Owned::new(CreateFileW(&HSTRING::from(path), GENERIC_READ.0, FILE_SHARE_READ | FILE_SHARE_WRITE, None, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, None).ok()?);
        let event = Owned::new(CreateEventW(None, true, false, None).ok()?);
        let mut wait = OVERLAPPED { hEvent: *event, ..Default::default() };
        let (mut report, mut size) = (vec![0u8; 1024], 0);
        // Windows wants room for the longest report, and says how long this one was.
        let _ = ReadFile(*file, Some(&mut report), None, Some(&mut wait));
        if GetOverlappedResultEx(*file, &wait, &mut size, PATIENCE_MS, false).is_err() {
            // What was asked has to end before the memory it writes to goes away.
            let _ = CancelIoEx(*file, Some(&wait));
            let _ = GetOverlappedResultEx(*file, &wait, &mut size, u32::MAX, false);
            return None;
        }
        report.truncate(size as usize);
        Some(report)
    }
}

fn hid_path(id: &str) -> Option<String> {
    let id = HSTRING::from(id);
    unsafe {
        let mut size = 0;
        if CM_Get_Device_Interface_List_SizeW(&mut size, &HID_INTERFACE, &id, CM_GET_DEVICE_INTERFACE_LIST_PRESENT) != CR_SUCCESS {
            return None;
        }
        let mut path = vec![0u16; size as usize];
        (CM_Get_Device_Interface_ListW(&HID_INTERFACE, &id, &mut path, CM_GET_DEVICE_INTERFACE_LIST_PRESENT) == CR_SUCCESS).then(|| split_texts(&path).into_iter().next()).flatten()
    }
}

fn playstation(id: &str) -> Option<Controller> {
    let (model, name) = model(id)?;
    let told = hid_path(id).and_then(|path| read_report(&path)).and_then(|report| battery_in(model, &report));
    Some(Controller { id: id.into(), name, bluetooth: id.contains("{00001124"), battery: told.map(|t| t.0), level: None, charging: told.is_some_and(|t| t.1) })
}

fn level_name(level: BATTERY_LEVEL) -> &'static str {
    match level {
        BATTERY_LEVEL_EMPTY => "empty",
        BATTERY_LEVEL_LOW => "low",
        BATTERY_LEVEL_MEDIUM => "medium",
        _ => "full",
    }
}

/// By cable there is no battery to tell.
fn xbox(slot: u32) -> Option<Controller> {
    let mut battery = XINPUT_BATTERY_INFORMATION::default();
    let read = unsafe { XInputGetBatteryInformation(slot, BATTERY_DEVTYPE_GAMEPAD, &mut battery) };
    let has_battery = [BATTERY_TYPE_ALKALINE, BATTERY_TYPE_NIMH].contains(&battery.BatteryType);
    (read == 0 && has_battery).then(|| Controller { id: format!("xbox {slot}"), name: "Xbox", bluetooth: false, battery: None, level: Some(level_name(battery.BatteryLevel)), charging: false })
}

pub fn read() -> Vec<Controller> {
    let ids: Vec<String> = present_ids("HID").into_iter().map(|id| id.to_uppercase()).collect();
    let mut found: Vec<Controller> = ids.iter().filter_map(|id| playstation(id)).collect();
    // Asking for controllers that are not there is slow, so only with one around.
    if ids.iter().any(|id| id.contains("IG_")) {
        found.extend((0..4).filter_map(xbox));
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn report(id: u8, length: usize, place: usize, status: u8) -> Vec<u8> {
        let mut report = vec![0u8; length];
        report[0] = id;
        report[place] = status;
        report
    }

    #[test]
    fn the_battery_is_found_in_each_kind_of_report() {
        assert_eq!(battery_in(Model::DualSense, &report(0x01, 64, 53, 0x07)), Some((75, false)));
        assert_eq!(battery_in(Model::DualSense, &report(0x31, 78, 54, 0x13)), Some((35, true)));
        assert_eq!(battery_in(Model::DualSense, &report(0x31, 78, 54, 0x2a)), Some((100, true)));
        assert_eq!(battery_in(Model::DualSense, &report(0x01, 64, 53, 0xa0)), None);
        assert_eq!(battery_in(Model::DualShock4, &report(0x01, 64, 30, 0x1b)), Some((100, true)));
        assert_eq!(battery_in(Model::DualShock4, &report(0x11, 78, 32, 0x02)), Some((25, false)));
        assert_eq!(battery_in(Model::DualSense, &report(0x01, 10, 5, 0x07)), None);
        assert_eq!(battery_in(Model::DualSense, &[]), None);
    }

    #[test]
    fn the_model_is_read_by_cable_and_by_bluetooth() {
        assert_eq!(model("HID\\VID_054C&PID_0CE6&MI_03\\8").unwrap().1, "DualSense");
        assert_eq!(model("HID\\{00001124-0000-1000-8000-00805F9B34FB}_VID&0002054C_PID&09CC\\8").unwrap().1, "DualShock 4");
        assert!(model("HID\\VID_046D&PID_0CE6\\1").is_none());
    }
}
