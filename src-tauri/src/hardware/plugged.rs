//! The USB devices, one entry for each thing the user sees, however many parts it has.

use crate::device_tree::{children, id_of, locate, present_ids, text_of, texts_of};
use windows::Win32::Devices::Properties::{
    DEVPKEY_Device_BusReportedDeviceDesc, DEVPKEY_Device_Class, DEVPKEY_Device_CompatibleIds, DEVPKEY_Device_FriendlyName, DEVPKEY_Device_HardwareIds, DEVPKEY_NAME,
};

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Device {
    pub id: String,
    /// Empty when the device does not say anything useful.
    pub name: String,
    /// "drive", "gamepad", "camera", "headset", "speaker", "microphone", "audio", "printer", "phone", "keyboard", "mouse", "input", "network", "bluetooth", "monitor" or "other".
    pub kind: &'static str,
}

impl Device {
    pub fn is_monitor(&self) -> bool {
        self.kind == "monitor"
    }
    pub fn is_drive(&self) -> bool {
        self.kind == "drive"
    }
}

/// What the device and all its parts say about themselves.
#[derive(Default)]
struct Parts { classes: Vec<String>, ids: Vec<String> }

impl Parts {
    fn has_class(&self, name: &str) -> bool {
        self.classes.iter().any(|class| class.eq_ignore_ascii_case(name))
    }
    fn has_id(&self, piece: &str) -> bool {
        self.ids.iter().any(|id| id.contains(piece))
    }
}

/// Controllers that call themselves "Wireless Controller", by maker and product.
const SONY_CONTROLLERS: [(&str, &str); 5] = [
    ("VID_054C&PID_0CE6", "DualSense"),
    ("VID_054C&PID_0DF2", "DualSense Edge"),
    ("VID_054C&PID_05C4", "DualShock 4"),
    ("VID_054C&PID_09CC", "DualShock 4"),
    ("VID_054C&PID_0BA0", "DualShock 4"),
];

/// A thing may be several: a headset has a microphone and buttons, a controller has a headphone jack. The first that fits names it.
fn kind(parts: &Parts) -> &'static str {
    let (plays, records) = (parts.has_id("{0.0.0.00000000}"), parts.has_id("{0.0.1.00000000}"));
    // "IG_" is how Windows marks controllers of the Xbox kind; the usages are joystick and gamepad.
    let is_gamepad = parts.has_id("IG_") || parts.has_id("UP:0001_U:0004") || parts.has_id("UP:0001_U:0005") || parts.has_class("XnaComposite") || parts.has_class("XboxComposite");
    let (types, points) = (parts.has_class("Keyboard"), parts.has_class("Mouse"));
    match () {
        _ if is_gamepad => "gamepad",
        _ if parts.has_class("WPD") && !parts.has_class("DiskDrive") => "phone",
        _ if parts.has_class("DiskDrive") => "drive",
        _ if parts.has_class("Camera") || parts.has_class("Image") => "camera",
        _ if parts.has_class("Printer") || parts.has_class("PrintQueue") || parts.has_id("USBPRINT") => "printer",
        _ if plays && records => "headset",
        _ if plays => "speaker",
        _ if records => "microphone",
        _ if parts.has_class("MEDIA") => "audio",
        _ if parts.has_class("Net") => "network",
        // Wireless receivers and gaming mice answer as both.
        _ if types && points => "input",
        _ if types => "keyboard",
        _ if points => "mouse",
        _ => "other",
    }
}

/// Names that describe the plug and not the thing.
fn is_generic(name: &str) -> bool {
    let name = name.to_lowercase();
    ["", "usb device", "usb receiver", "wireless controller", "controller", "usb storage", "mass storage", "mass storage device"].contains(&name.trim())
        || ["composite", "generic", "genérico", "usb input device", "entrada usb", "armazenamento em massa", "mass storage", "unknown"].iter().any(|piece| name.contains(piece))
}

/// "SanDisk Ultra USB Device" is a "SanDisk Ultra".
fn tidy(name: &str) -> String {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    name.strip_suffix(" USB Device").or_else(|| name.strip_suffix(" SCSI Disk Device")).unwrap_or(&name).to_string()
}

fn choose_name(id: &str, said: &[String]) -> String {
    if let Some((_, name)) = SONY_CONTROLLERS.iter().find(|(maker, _)| id.contains(maker)) {
        return name.to_string();
    }
    said.iter().map(|name| tidy(name)).find(|name| !is_generic(name)).unwrap_or_default()
}

fn gather(node: u32, parts: &mut Parts) {
    parts.classes.push(text_of(node, &DEVPKEY_Device_Class));
    parts.ids.push(id_of(node));
    parts.ids.extend(texts_of(node, &DEVPKEY_Device_HardwareIds));
    for child in children(node).into_iter().filter(|&child| !is_whole_device(&id_of(child))) {
        gather(child, parts);
    }
}

/// "USB\VID_0951&PID_16DF\1" is a device; with "&MI_00" or "&LAMPARRAY" it is one of its parts.
fn is_whole_device(id: &str) -> bool {
    let mut pieces = id.split('\\');
    pieces.next() == Some("USB") && pieces.next().is_some_and(|model| model.starts_with("VID_") && model.matches('&').count() == 1)
}

/// What makes the computer's own Bluetooth, inside it or on a plug. The sound of a paired headset hangs from it, so its parts would name it a sound device.
fn makes_bluetooth(class: &str, kinds: &[String]) -> bool {
    class.eq_ignore_ascii_case("Bluetooth") || kinds.iter().any(|kind| kind.to_uppercase().contains("CLASS_E0&SUBCLASS_01&PROT_01"))
}

/// A hub is only a way to more plugs.
fn is_hub(kinds: &[String]) -> bool {
    kinds.iter().map(|kind| kind.to_uppercase()).any(|kind| kind.contains("CLASS_09") || kind.contains("_HUB"))
}

fn read_device(id: String) -> Option<Device> {
    let node = locate(&id)?;
    let kinds = texts_of(node, &DEVPKEY_Device_CompatibleIds);
    if is_hub(&kinds) {
        return None;
    }
    let mut parts = Parts::default();
    gather(node, &mut parts);
    let said = |node: u32| [&DEVPKEY_Device_BusReportedDeviceDesc, &DEVPKEY_Device_FriendlyName, &DEVPKEY_NAME].map(|key| text_of(node, key));
    let names: Vec<String> = said(node).into_iter().chain(children(node).into_iter().flat_map(said)).collect();
    let kind = if makes_bluetooth(&text_of(node, &DEVPKEY_Device_Class), &kinds) { "bluetooth" } else { kind(&parts) };
    Some(Device { name: choose_name(&id, &names), kind, id })
}

/// Two parts of the same thing, such as both sides of a USB 3 plug, are told apart only by their id.
pub fn read() -> Vec<Device> {
    let mut found: Vec<Device> = present_ids("USB").into_iter().map(|id| id.to_uppercase()).filter(|id| is_whole_device(id)).filter_map(read_device).collect();
    found.extend(super::monitors::read());
    found.sort_by(|a, b| (&a.name, &a.id).cmp(&(&b.name, &b.id)));
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parts(classes: &[&str], ids: &[&str]) -> Parts {
        Parts { classes: classes.iter().map(|c| c.to_string()).collect(), ids: ids.iter().map(|c| c.to_string()).collect() }
    }

    #[test]
    fn each_thing_is_named_by_what_it_is_for() {
        let endpoint = |way| format!("SWD\\MMDEVAPI\\{{0.0.{way}.00000000}}.{{x}}");
        let (plays, records) = (endpoint(0), endpoint(1));
        for (expected, classes, ids) in [
            ("drive", vec!["USB", "DiskDrive"], vec!["USBSTOR\\DISK"]),
            ("drive", vec!["USB", "DiskDrive", "WPD"], vec![]),
            ("phone", vec!["WPD"], vec![]),
            ("gamepad", vec!["HIDClass", "MEDIA"], vec!["HID_DEVICE_UP:0001_U:0005", plays.as_str(), records.as_str()]),
            ("gamepad", vec!["XnaComposite"], vec![]),
            ("gamepad", vec!["HIDClass"], vec!["HID\\VID_045E&PID_02FF&IG_00"]),
            ("camera", vec!["Camera", "MEDIA"], vec![records.as_str()]),
            ("headset", vec!["MEDIA", "HIDClass"], vec![plays.as_str(), records.as_str()]),
            ("microphone", vec!["MEDIA"], vec![records.as_str()]),
            ("speaker", vec!["MEDIA"], vec![plays.as_str()]),
            ("audio", vec!["MEDIA"], vec![]),
            ("input", vec!["Keyboard", "Mouse"], vec![]),
            ("keyboard", vec!["HIDClass", "Keyboard"], vec![]),
            ("mouse", vec!["Mouse"], vec![]),
            ("other", vec!["HIDClass"], vec![]),
        ] {
            assert_eq!(kind(&parts(&classes, &ids)), expected, "{classes:?} {ids:?}");
        }
    }

    #[test]
    fn the_name_is_of_the_thing_and_not_of_its_plug() {
        let name = |id: &str, said: &[&str]| choose_name(id, &said.iter().map(|s| s.to_string()).collect::<Vec<_>>());
        assert_eq!(name("USB\\X", &["HyperX SoloCast", "USB Composite Device"]), "HyperX SoloCast");
        assert_eq!(name("USB\\X", &["USB Receiver", "PRO WIRELESS"]), "PRO WIRELESS");
        assert_eq!(name("USB\\X", &["Mass Storage Device", "", "SanDisk Ultra USB Device"]), "SanDisk Ultra");
        assert_eq!(name("USB\\X", &["USB DEVICE", "Dispositivo de Entrada USB"]), "");
        assert_eq!(name("USB\\VID_054C&PID_0CE6\\1", &["Wireless Controller"]), "DualSense");
    }

    #[test]
    fn a_part_is_not_a_device() {
        assert!(is_whole_device("USB\\VID_0951&PID_16DF\\1"));
        assert!(!is_whole_device("USB\\VID_0951&PID_16DF&MI_00\\1"));
        assert!(!is_whole_device("USB\\VID_046D&PID_C539&LAMPARRAY\\SLOT00"));
    }

    #[test]
    fn the_bluetooth_of_the_computer_is_not_one_of_its_devices() {
        assert!(makes_bluetooth("Bluetooth", &[]));
        assert!(makes_bluetooth("USB", &["USB\\Class_E0&SubClass_01&Prot_01".into()]));
        assert!(!makes_bluetooth("MEDIA", &["USB\\Class_01&SubClass_01".into()]));
    }

    #[test]
    fn hubs_are_left_out_however_they_are_written() {
        for kind in ["USB\\Class_09&SubClass_00&Prot_01", "USB\\USB20_HUB", "USB\\USB30_HUB"] {
            assert!(is_hub(&[kind.to_string()]), "{kind}");
        }
        assert!(!is_hub(&["USB\\Class_03".to_string()]));
    }
}
