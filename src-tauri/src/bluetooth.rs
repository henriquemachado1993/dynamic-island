//! Connected Bluetooth devices and their battery, as Windows keeps them in the device tree.
//! Nothing is asked of the devices: headsets that never report a battery simply have none.

use crate::device_tree::{ids, key, locate_as, property, text};
use windows::Win32::Devices::DeviceAndDriverInstallation::{CM_GETIDLIST_FILTER_PRESENT, CM_LOCATE_DEVNODE_FLAGS, CM_LOCATE_DEVNODE_NORMAL};
use windows::Win32::Devices::Properties::{DEVPKEY_Device_ContainerId, DEVPKEY_Device_FriendlyName, DEVPKEY_NAME};
use windows::Win32::Foundation::DEVPROPKEY;

const BATTERY: DEVPROPKEY = key(0x104ea319_6ee2_4701_bd47_8ddbf425bbe5, 2);
const CONNECTED: DEVPROPKEY = key(0x83da6326_97a6_4088_9453_a1923f573b29, 15);
const CLASS: DEVPROPKEY = key(0x2bd67d8b_8beb_48d5_87e0_6cda3428040a, 10);

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Device {
    id: String,
    name: String,
    /// "headphones", "speaker", "keyboard", "mouse", "gamepad", "phone" or "other".
    kind: &'static str,
    battery: Option<u8>,
}

/// One entry of the device tree. A headset has several, tied together by the container.
struct Node { container: Vec<u8>, main: bool, name: String, connected: bool, class: u32, battery: Option<u8> }

fn read_node(id: &str, locate: CM_LOCATE_DEVNODE_FLAGS) -> Option<Node> {
    let node = locate_as(id, locate)?;
    Some(Node {
        container: property(node, &DEVPKEY_Device_ContainerId)?,
        main: id.to_uppercase().contains("\\DEV_"),
        name: property(node, &DEVPKEY_Device_FriendlyName).or_else(|| property(node, &DEVPKEY_NAME)).map(text).unwrap_or_default(),
        connected: property(node, &CONNECTED).is_some_and(|d| d[0] != 0),
        class: property(node, &CLASS).filter(|d| d.len() >= 4).map_or(0, |d| u32::from_le_bytes([d[0], d[1], d[2], d[3]])),
        battery: property(node, &BATTERY).map(|d| d[0]).filter(|&b| b <= 100),
    })
}

fn nodes(present: u32, locate: CM_LOCATE_DEVNODE_FLAGS) -> Vec<Node> {
    ["BTHENUM", "BTHLE"].iter().flat_map(|bus| ids(bus, present)).filter_map(|id| read_node(&id, locate)).collect()
}

/// The class every Bluetooth device announces: a major group and a detail inside it.
fn kind(class: u32) -> &'static str {
    let (major, minor) = (class >> 8 & 0x1f, class >> 2 & 0x3f);
    match (major, minor) {
        (2, _) => "phone",
        (4, 5 | 7 | 8 | 10) => "speaker",
        (4, _) => "headphones",
        (5, m) if m & 0x0f == 1 || m & 0x0f == 2 => "gamepad",
        (5, m) if m >> 4 & 1 == 1 => "keyboard",
        (5, m) if m >> 4 == 2 => "mouse",
        _ => "other",
    }
}

fn devices(nodes: &[Node]) -> Vec<Device> {
    let mut found: Vec<Device> = nodes
        .iter()
        .filter(|n| n.main && n.connected && !n.name.is_empty())
        .map(|n| Device {
            id: n.container.iter().map(|b| format!("{b:02x}")).collect(),
            name: n.name.clone(),
            kind: kind(n.class),
            // Headsets report it on their hands-free part, others on the device itself.
            battery: n.battery.or_else(|| nodes.iter().filter(|o| o.container == n.container).find_map(|o| o.battery)),
        })
        .collect();
    // Dual mode devices show up once as classic and once as low energy.
    found.sort_by(|a, b| (&a.id, a.kind == "other").cmp(&(&b.id, b.kind == "other")));
    found.dedup_by(|a, b| a.id == b.id);
    found.sort_by(|a, b| a.name.cmp(&b.name));
    found
}

pub fn read() -> Vec<Device> {
    devices(&nodes(CM_GETIDLIST_FILTER_PRESENT, CM_LOCATE_DEVNODE_NORMAL))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn node(container: u8, main: bool, connected: bool, class: u32, battery: Option<u8>) -> Node {
        Node { container: vec![container], main, name: format!("n{container}"), connected, class, battery }
    }

    #[test]
    fn battery_comes_from_any_part_of_a_connected_device() {
        let found = devices(&[
            node(1, true, true, 0x240404, None),
            node(1, false, false, 0, Some(70)),
            node(1, true, true, 0, None),
            node(2, true, false, 0x240404, Some(50)),
            node(3, true, true, 0x000580, Some(9)),
        ]);
        let seen: Vec<_> = found.iter().map(|d| (d.name.as_str(), d.kind, d.battery)).collect();
        assert_eq!(seen, [("n1", "headphones", Some(70)), ("n3", "mouse", Some(9))]);
    }

    #[test]
    fn classes_are_told_apart() {
        let kinds = [0x240404, 0x240418, 0x240414, 0x000540, 0x002580, 0x002508, 0x5a020c, 0].map(kind);
        assert_eq!(kinds, ["headphones", "headphones", "speaker", "keyboard", "mouse", "gamepad", "phone", "other"]);
    }

    /// Everything ever paired: `cargo test paired -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn paired() {
        use windows::Win32::Devices::DeviceAndDriverInstallation::CM_LOCATE_DEVNODE_PHANTOM;
        for n in nodes(0, CM_LOCATE_DEVNODE_PHANTOM) {
            println!("{} | main={} connected={} class={:#x} {} battery={:?} container={}", n.name, n.main, n.connected, n.class, kind(n.class), n.battery, n.container.len());
        }
        let start = std::time::Instant::now();
        println!("now={:?} took={:?}", read(), start.elapsed());
    }
}
