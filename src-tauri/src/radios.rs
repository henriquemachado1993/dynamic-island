//! Turning Wi-Fi and Bluetooth on and off, and which Wi-Fi network is in use.

use windows::core::Result;
use windows::Devices::Radios::{Radio, RadioAccessStatus, RadioKind, RadioState};
use windows::Networking::Connectivity::{NetworkConnectivityLevel, NetworkInformation};
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_REMOTESESSION};

#[derive(serde::Serialize, Default, Debug)]
pub struct Radios {
    /// None when the computer does not have it.
    wifi: Option<bool>,
    bluetooth: Option<bool>,
    /// The name of the Wi-Fi network, while connected to one.
    network: Option<String>,
    /// The user is in from another computer, so turning Wi-Fi off may throw them out.
    remote: bool,
}

fn find(kind: RadioKind) -> Result<Option<Radio>> {
    let radios = Radio::GetRadiosAsync()?.get()?;
    Ok(radios.into_iter().find(|radio| radio.Kind().is_ok_and(|k| k == kind)))
}

fn is_on(kind: RadioKind) -> Option<bool> {
    // One switched off by a button on the computer cannot be turned on from here.
    match find(kind).ok()??.State().ok()? {
        RadioState::On => Some(true),
        RadioState::Off => Some(false),
        _ => None,
    }
}

fn kind_named(name: &str) -> Option<RadioKind> {
    match name {
        "wifi" => Some(RadioKind::WiFi),
        "bluetooth" => Some(RadioKind::Bluetooth),
        _ => None,
    }
}

fn switch(kind: RadioKind, on: bool) -> Result<bool> {
    if Radio::RequestAccessAsync()?.get()? != RadioAccessStatus::Allowed {
        return Ok(false);
    }
    let Some(radio) = find(kind)? else { return Ok(false) };
    Ok(radio.SetStateAsync(if on { RadioState::On } else { RadioState::Off })?.get()? == RadioAccessStatus::Allowed)
}

/// The name Windows gave to the connection. Asking the Wi-Fi card for it would need the location permission.
fn network_name() -> Result<Option<String>> {
    for profile in NetworkInformation::GetConnectionProfiles()? {
        if profile.IsWlanConnectionProfile()? && profile.GetNetworkConnectivityLevel()? != NetworkConnectivityLevel::None {
            return Ok(Some(profile.ProfileName()?.to_string()).filter(|name| !name.is_empty()));
        }
    }
    Ok(None)
}

#[tauri::command(async)]
pub fn radios() -> Radios {
    let remote = unsafe { GetSystemMetrics(SM_REMOTESESSION) } != 0;
    Radios { wifi: is_on(RadioKind::WiFi), bluetooth: is_on(RadioKind::Bluetooth), network: network_name().ok().flatten(), remote }
}

/// False when Windows refused.
#[tauri::command(async)]
pub fn switch_radio(name: String, on: bool) -> bool {
    kind_named(&name).is_some_and(|kind| switch(kind, on).unwrap_or(false))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_two_radios_can_be_switched() {
        assert!(kind_named("wifi").is_some() && kind_named("bluetooth").is_some());
        assert!(kind_named("mobile").is_none() && !switch_radio("".into(), true));
    }

    /// Asks each radio to stay as it is: `cargo test radios_answer -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn radios_answer() {
        let now = radios();
        println!("{now:?}");
        for (name, state) in [("wifi", now.wifi), ("bluetooth", now.bluetooth)] {
            if let Some(on) = state {
                assert!(switch_radio(name.into(), on));
            }
        }
    }
}
