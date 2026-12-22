//! Volume of each app that has sound open on the default output.

use std::collections::BTreeMap;
use std::sync::atomic::AtomicBool;
use windows::core::{Interface, Result, PWSTR};
use windows::Win32::Foundation::{CloseHandle, S_OK};
use windows::Win32::Media::Audio::{
    eConsole, eRender, AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume,
};
use windows::Win32::System::Com::CLSCTX_ALL;
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};

/// Not an app: the page gives it a name in the user's language.
const SYSTEM_SOUNDS: &str = "@windows";

/// The mixer is on screen, the only place that shows these.
pub static SHOWN: AtomicBool = AtomicBool::new(false);

#[derive(Clone, serde::Serialize)]
pub struct App {
    name: String,
    volume: u32,
    muted: bool,
}

unsafe fn process_name(pid: u32) -> Option<String> {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut path = [0u16; 1024];
        let mut len = path.len() as u32;
        let read = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(path.as_mut_ptr()), &mut len);
        let _ = CloseHandle(process);
        read.ok()?;
        let path = String::from_utf16_lossy(&path[..len as usize]);
        Some(friendly(path.rsplit('\\').next()?))
    }
}

/// "chrome.exe" as people know it.
pub fn friendly(name: &str) -> String {
    let short = name.strip_suffix(".exe").or_else(|| name.strip_suffix(".EXE")).unwrap_or(name);
    match short.to_lowercase().as_str() {
        "msedge" | "msedgewebview2" => "Edge".into(),
        "msteams" | "ms-teams" => "Teams".into(),
        // Firefox signs its media session with a hash instead of a name.
        "308046b0af4a39cb" => "Firefox".into(),
        "vlc" => "VLC".into(),
        _ => {
            let mut letters = short.chars();
            letters.next().map(|c| c.to_uppercase().collect::<String>() + letters.as_str()).unwrap_or_default()
        }
    }
}

unsafe fn sessions(devices: &IMMDeviceEnumerator) -> Result<Vec<(String, ISimpleAudioVolume)>> {
    unsafe {
        let device = devices.GetDefaultAudioEndpoint(eRender, eConsole)?;
        let list = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)?.GetSessionEnumerator()?;
        let mut found = vec![];
        for i in 0..list.GetCount()? {
            let Ok(session) = list.GetSession(i).and_then(|s| s.cast::<IAudioSessionControl2>()) else { continue };
            if session.GetState()? == AudioSessionStateExpired {
                continue;
            }
            let name = if session.IsSystemSoundsSession() == S_OK {
                Some(SYSTEM_SOUNDS.to_string())
            } else {
                session.GetProcessId().ok().and_then(|pid| process_name(pid))
            };
            if let (Some(name), Ok(volume)) = (name, session.cast()) {
                found.push((name, volume));
            }
        }
        Ok(found)
    }
}

/// One entry per app, even when it opened several streams.
pub unsafe fn read(devices: &IMMDeviceEnumerator) -> Vec<App> {
    unsafe {
        let mut apps = BTreeMap::new();
        for (name, volume) in sessions(devices).unwrap_or_default() {
            apps.entry(name.clone()).or_insert_with(|| App {
                name,
                volume: (volume.GetMasterVolume().unwrap_or(0.0) * 100.0).round() as u32,
                muted: volume.GetMute().is_ok_and(|m| m.as_bool()),
            });
        }
        apps.into_values().collect()
    }
}

/// Without a level it flips the mute instead.
pub unsafe fn set(devices: &IMMDeviceEnumerator, app: &str, level: Option<f32>) -> Result<()> {
    unsafe {
        let mine: Vec<_> = sessions(devices)?.into_iter().filter(|(name, _)| name == app).map(|(_, v)| v).collect();
        let mute = level.is_none() && !mine.first().is_some_and(|v| v.GetMute().is_ok_and(|m| m.as_bool()));
        for volume in mine {
            if let Some(level) = level {
                volume.SetMasterVolume((level / 100.0).clamp(0.0, 1.0), std::ptr::null())?;
            }
            volume.SetMute(mute, std::ptr::null())?;
        }
        Ok(())
    }
}
