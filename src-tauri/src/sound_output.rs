//! The devices sound can come out of, and changing which one Windows uses.

use windows::core::{interface, IUnknown, IUnknown_Vtbl, Result, GUID, HRESULT, HSTRING, PCWSTR};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Media::Audio::{
    eCommunications, eConsole, eMultimedia, eRender, DigitalAudioDisplayDevice, ERole, EndpointFormFactor, Headphones, Headset, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    PKEY_AudioEndpoint_FormFactor,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ};

/// Windows has no documented way to change the default device. This is what its own settings use, the same since
/// Windows 7. Only the last function is called: the ones before it are here to keep its place in the table.
#[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
unsafe trait IPolicyConfig: IUnknown {
    fn get_mix_format(&self) -> HRESULT;
    fn get_device_format(&self) -> HRESULT;
    fn reset_device_format(&self) -> HRESULT;
    fn set_device_format(&self) -> HRESULT;
    fn get_processing_period(&self) -> HRESULT;
    fn set_processing_period(&self) -> HRESULT;
    fn get_share_mode(&self) -> HRESULT;
    fn set_share_mode(&self) -> HRESULT;
    fn get_property_value(&self) -> HRESULT;
    fn set_property_value(&self) -> HRESULT;
    fn set_default_endpoint(&self, device: PCWSTR, role: ERole) -> HRESULT;
}
const POLICY_CONFIG: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

#[derive(serde::Serialize, Debug, Clone, PartialEq)]
pub struct Output { id: String, name: String, kind: &'static str, current: bool }

fn id_of(device: &IMMDevice) -> Result<String> {
    unsafe {
        let text = device.GetId()?;
        let id = text.to_string().unwrap_or_default();
        CoTaskMemFree(Some(text.0 as *const _));
        Ok(id)
    }
}

fn name_of(device: &IMMDevice) -> Result<String> {
    unsafe { Ok(device.OpenPropertyStore(STGM_READ)?.GetValue(&PKEY_Device_FriendlyName)?.to_string()) }
}

fn kind_of(device: &IMMDevice) -> &'static str {
    let form = unsafe { device.OpenPropertyStore(STGM_READ).and_then(|store| store.GetValue(&PKEY_AudioEndpoint_FormFactor)) };
    match form.ok().and_then(|value| u32::try_from(&value).ok()).map(|form| EndpointFormFactor(form as i32)) {
        Some(form) if form == Headphones || form == Headset => "headphones",
        Some(form) if form == DigitalAudioDisplayDevice => "screen",
        _ => "speakers",
    }
}

fn devices() -> Result<IMMDeviceEnumerator> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
    }
}

fn used_for(devices: &IMMDeviceEnumerator, role: ERole) -> Option<String> {
    unsafe { devices.GetDefaultAudioEndpoint(eRender, role) }.and_then(|device| id_of(&device)).ok()
}

fn list() -> Result<Vec<Output>> {
    unsafe {
        let devices = devices()?;
        let current = used_for(&devices, eConsole);
        let active = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        let read = |at| -> Result<Output> {
            let device = active.Item(at)?;
            let id = id_of(&device)?;
            Ok(Output { name: name_of(&device)?, kind: kind_of(&device), current: current.as_ref() == Some(&id), id })
        };
        Ok((0..active.GetCount()?).filter_map(|at| read(at).ok()).collect())
    }
}

/// Whether the sound goes to someone's ears, where no microphone hears it.
pub fn is_headphones() -> bool {
    devices().and_then(|devices| unsafe { devices.GetDefaultAudioEndpoint(eRender, eConsole) }).is_ok_and(|device| kind_of(&device) == "headphones")
}

/// Calls follow the sound only when they were together: some people keep them on a headset on purpose.
fn roles_to_change(sound: Option<String>, calls: Option<String>) -> Vec<ERole> {
    let together = sound == calls;
    [eConsole, eMultimedia].into_iter().chain(together.then_some(eCommunications)).collect()
}

fn change(id: &str) -> Result<()> {
    let devices = devices()?;
    let roles = roles_to_change(used_for(&devices, eConsole), used_for(&devices, eCommunications));
    let id = HSTRING::from(id);
    unsafe {
        let policy: IPolicyConfig = CoCreateInstance(&POLICY_CONFIG, None, CLSCTX_ALL)?;
        roles.into_iter().try_for_each(|role| policy.set_default_endpoint(PCWSTR(id.as_ptr()), role).ok())
    }
}

#[tauri::command(async)]
pub fn sound_outputs() -> Vec<Output> {
    list().unwrap_or_default()
}

/// False when Windows refused, or when the device is gone.
#[tauri::command(async)]
pub fn use_sound_output(id: String) -> bool {
    list().is_ok_and(|known| known.iter().any(|output| output.id == id)) && change(&id).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calls_kept_on_another_device_stay_there() {
        let id = |name: &str| Some(name.to_string());
        assert_eq!(roles_to_change(id("speakers"), id("speakers")), [eConsole, eMultimedia, eCommunications]);
        assert_eq!(roles_to_change(id("speakers"), id("headset")), [eConsole, eMultimedia]);
    }

    /// `cargo test names_here -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn names_here() {
        list().unwrap().iter().for_each(|output| println!("{output:?}"));
    }

    /// Changes the real output for an instant and puts it back: `cargo test outputs_here -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn outputs_here() {
        let now = || [eConsole, eMultimedia, eCommunications].map(|role| used_for(&devices().unwrap(), role));
        let (outputs, before) = (list().unwrap(), now());
        outputs.iter().for_each(|output| println!("{} {} [{}]", if output.current { "*" } else { " " }, output.name, output.kind));
        let current = outputs.iter().find(|output| output.current).unwrap().id.clone();
        // Calls kept on the other one would come back together with the sound.
        let Some(other) = outputs.iter().find(|output| !output.current && before[2].as_ref() != Some(&output.id)) else { return };
        assert!(use_sound_output(other.id.clone()));
        let moved = now();
        assert!(use_sound_output(current));
        assert_eq!(moved[0], Some(other.id.clone()));
        assert_eq!(now(), before);
        assert!(!use_sound_output("nothing like this".into()));
    }
}
