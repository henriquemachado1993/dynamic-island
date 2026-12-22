//! Monitors on a cable that take orders through it (DDC/CI). Some do not, or have it turned off in their own menu.

use super::Screen;
use crate::hardware::monitors::name_at;
use windows::core::{BOOL, PCWSTR};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR, GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
};
use windows::Win32::Foundation::{HANDLE, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, EnumDisplayMonitors, GetMonitorInfoW, DISPLAY_DEVICEW, HDC, HMONITOR, MONITORINFOEXW};
use windows::Win32::UI::WindowsAndMessaging::EDD_GET_DEVICE_INTERFACE_NAME;

/// The levels a monitor accepts, and the one it is in.
struct Levels { least: u32, now: u32, most: u32 }

unsafe extern "system" fn keep(monitor: HMONITOR, _: HDC, _: *mut RECT, found: LPARAM) -> BOOL {
    unsafe { (*(found.0 as *mut Vec<HMONITOR>)).push(monitor) };
    true.into()
}

/// The path of one of the screens that show this part of the desktop: two when they are mirrored.
fn path_of(monitor: HMONITOR, index: u32) -> String {
    let mut about = MONITORINFOEXW::default();
    about.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
    let mut screen = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
    unsafe {
        let found = GetMonitorInfoW(monitor, &mut about as *mut _ as _).as_bool()
            && EnumDisplayDevicesW(PCWSTR(about.szDevice.as_ptr()), index, &mut screen, EDD_GET_DEVICE_INTERFACE_NAME).as_bool();
        if found { crate::device_tree::split_texts(&screen.DeviceID).into_iter().next().unwrap_or_default() } else { String::new() }
    }
}

/// Goes through the screens that answer. `wants` spares asking the others, because each answer is slow.
fn on_each<T>(wants: impl Fn(&str) -> bool, mut act: impl FnMut(HANDLE, String, Levels) -> T) -> Vec<T> {
    let (mut monitors, mut done) = (Vec::<HMONITOR>::new(), vec![]);
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(keep), LPARAM(&mut monitors as *mut _ as isize));
        for monitor in monitors {
            let mut count = 0;
            if GetNumberOfPhysicalMonitorsFromHMONITOR(monitor, &mut count).is_err() || count == 0 {
                continue;
            }
            let mut screens = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(monitor, &mut screens).is_err() {
                continue;
            }
            for (index, screen) in screens.iter().enumerate() {
                let path = path_of(monitor, index as u32);
                if !wants(&path) {
                    continue;
                }
                let (handle, mut levels) = (screen.hPhysicalMonitor, Levels { least: 0, now: 0, most: 0 });
                if GetMonitorBrightness(handle, &mut levels.least, &mut levels.now, &mut levels.most) != 0 && levels.most > levels.least {
                    done.push(act(handle, path, levels));
                }
            }
            let _ = DestroyPhysicalMonitors(&screens);
        }
    }
    done
}

fn percent_of(levels: &Levels) -> u8 {
    let (above, range) = (levels.now.clamp(levels.least, levels.most) - levels.least, levels.most - levels.least);
    ((above * 100 + range / 2) / range) as u8
}

fn level_at(percent: u8, levels: &Levels) -> u32 {
    levels.least + (percent as u32 * (levels.most - levels.least) + 50) / 100
}

pub fn read() -> Vec<Screen> {
    on_each(|_| true, |_, id, levels| Screen { name: name_at(&id), percent: percent_of(&levels), id })
}

pub fn set(id: &str, percent: u8) {
    on_each(|path| path == id, |screen, _, levels| unsafe { SetMonitorBrightness(screen, level_at(percent, &levels)) });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every part of the desktop is on some screen, and Windows gives its path even in a remote session.
    #[test]
    fn each_screen_has_a_path() {
        let mut monitors = Vec::<HMONITOR>::new();
        let _ = unsafe { EnumDisplayMonitors(None, None, Some(keep), LPARAM(&mut monitors as *mut _ as isize)) };
        for monitor in monitors {
            assert!(path_of(monitor, 0).starts_with(r"\\?\DISPLAY#"), "{}", path_of(monitor, 0));
        }
    }

    #[test]
    fn percent_and_level_agree_whatever_the_range() {
        for (least, most) in [(0, 100), (10, 90), (0, 255)] {
            for percent in [0, 37, 100] {
                let levels = Levels { least, now: 0, most };
                let now = level_at(percent, &levels);
                assert!(percent_of(&Levels { now, ..levels }).abs_diff(percent) <= 1);
            }
        }
    }
}
