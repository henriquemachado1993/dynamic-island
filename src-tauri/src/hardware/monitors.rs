//! Screens, by the name each one keeps in its own description.

use super::plugged::Device;
use crate::device_tree::present_ids;
use winreg::enums::HKEY_LOCAL_MACHINE;
use winreg::RegKey;

const NAME_BLOCK: [u8; 4] = [0, 0, 0, 0xfc];

/// A screen's description (EDID) has four blocks of 18 bytes; one of them holds its name.
fn name_in(edid: &[u8]) -> Option<String> {
    let block = edid.get(54..126)?.chunks_exact(18).find(|block| block.starts_with(&NAME_BLOCK))?;
    let name: String = block[5..].iter().take_while(|&&b| b != b'\n').map(|&b| b as char).collect();
    let name = name.trim();
    (!name.is_empty()).then(|| name.to_string())
}

/// The name of the screen behind a path such as "\\?\DISPLAY#MSI3CB5#5&1dcb#{...}". Empty when it keeps none.
pub fn name_at(path: &str) -> String {
    device_in(path).and_then(read_monitor).map(|screen| screen.name).unwrap_or_default()
}

fn device_in(path: &str) -> Option<String> {
    let (device, _) = path.strip_prefix("\\\\?\\")?.rsplit_once('#')?;
    Some(device.replace('#', "\\"))
}

/// One without a name belongs to a remote session or a virtual screen.
fn read_monitor(id: String) -> Option<Device> {
    let details = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(format!("SYSTEM\\CurrentControlSet\\Enum\\{id}\\Device Parameters")).ok()?;
    let edid = details.get_raw_value("EDID").ok()?.bytes;
    Some(Device { name: name_in(&edid)?, kind: "monitor", id })
}

pub fn read() -> Vec<Device> {
    present_ids("DISPLAY").into_iter().filter_map(read_monitor).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_path_of_a_screen_leads_to_its_device() {
        assert_eq!(device_in(r"\\?\DISPLAY#MSI3CB5#5&1dcb6774&1&UID4355#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}").as_deref(), Some(r"DISPLAY\MSI3CB5\5&1dcb6774&1&UID4355"));
        assert_eq!(device_in(""), None);
    }

    #[test]
    fn finds_the_name_among_the_blocks() {
        let mut edid = vec![0u8; 128];
        edid[72..77].copy_from_slice(&[0, 0, 0, 0xfc, 0]);
        edid[77..90].copy_from_slice(b"MSI G271\n    ");
        assert_eq!(name_in(&edid).as_deref(), Some("MSI G271"));
        assert_eq!(name_in(&[0; 128]), None);
        assert_eq!(name_in(&[]), None);
    }
}
