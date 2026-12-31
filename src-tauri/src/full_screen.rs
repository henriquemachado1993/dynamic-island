//! Whether an app covers the whole screen. Windows says so too when what covers it is a window nobody sees, such as the
//! layer of another program, or the island's own on a small screen. With the desktop in front that is looked at again.

use crate::rick::actions::open_windows::{class_of, is_of_the_user};
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::Shell::{QUERY_USER_NOTIFICATION_STATE, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetForegroundWindow, GetWindowLongW, GetWindowRect, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT};

const DESKTOP: &[&str] = &["Progman", "WorkerW"];

/// `screen` is what Windows answered.
pub fn is_covered(screen: QUERY_USER_NOTIFICATION_STATE) -> bool {
    decide(screen, is_desktop_in_front, an_app_covers_a_screen)
}

/// A film on one screen still counts after a click on the desktop of the other.
fn decide(screen: QUERY_USER_NOTIFICATION_STATE, desktop_in_front: impl Fn() -> bool, app_covers: impl Fn() -> bool) -> bool {
    match screen {
        QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE => true,
        QUNS_BUSY => !desktop_in_front() || app_covers(),
        _ => false,
    }
}

fn is_desktop_in_front() -> bool {
    DESKTOP.contains(&class_of(unsafe { GetForegroundWindow() }).as_str())
}

fn an_app_covers_a_screen() -> bool {
    unsafe extern "system" fn look(window: HWND, found: LPARAM) -> BOOL {
        let covers = takes_clicks(unsafe { GetWindowLongW(window, GWL_EXSTYLE) } as u32) && is_of_the_user(window) && covers_its_screen(window);
        if covers { unsafe { *(found.0 as *mut bool) = true } }
        BOOL(!covers as i32)
    }
    let mut found = false;
    // Stopping at the first one also counts as an error.
    let _ = unsafe { EnumWindows(Some(look), LPARAM(&mut found as *mut _ as isize)) };
    found
}

/// The layers of other programs let the click through or never come to the front.
fn takes_clicks(style: u32) -> bool {
    style & (WS_EX_TRANSPARENT.0 | WS_EX_NOACTIVATE.0) == 0
}

fn covers_its_screen(window: HWND) -> bool {
    let mut place = RECT::default();
    let mut screen = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    unsafe {
        GetWindowRect(window, &mut place).is_ok() && GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &mut screen).as_bool() && covers(&place, &screen.rcMonitor)
    }
}

fn covers(window: &RECT, screen: &RECT) -> bool {
    window.left <= screen.left && window.top <= screen.top && window.right >= screen.right && window.bottom >= screen.bottom
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::UI::Shell::{QUNS_ACCEPTS_NOTIFICATIONS, QUNS_APP, QUNS_NOT_PRESENT};

    #[test]
    fn an_unseen_window_over_the_desktop_is_not_full_screen() {
        assert!(!decide(QUNS_BUSY, || true, || false));
    }

    #[test]
    fn films_and_games_still_cover_the_island() {
        assert!(decide(QUNS_BUSY, || false, || false));
        assert!(decide(QUNS_BUSY, || true, || true), "a film on the other screen");
        assert!(decide(QUNS_RUNNING_D3D_FULL_SCREEN, || true, || false));
        assert!(decide(QUNS_PRESENTATION_MODE, || true, || false));
    }

    #[test]
    fn nothing_else_covers_it_nor_looks_at_the_windows() {
        for screen in [QUNS_ACCEPTS_NOTIFICATIONS, QUNS_APP, QUNS_NOT_PRESENT] {
            assert!(!decide(screen, || panic!("looked"), || panic!("looked")));
        }
    }

    #[test]
    fn only_the_whole_screen_counts() {
        let screen = RECT { left: 0, top: 0, right: 1920, bottom: 1080 };
        assert!(covers(&RECT { left: -60, top: 0, right: 1980, bottom: 1200 }, &screen));
        assert!(!covers(&RECT { bottom: 1032, ..screen }, &screen));
    }

    #[test]
    fn layers_of_other_programs_are_told_apart() {
        assert!(takes_clicks(0x100));
        assert!(!takes_clicks(0x100 | WS_EX_TRANSPARENT.0));
        assert!(!takes_clicks(0x100 | WS_EX_NOACTIVATE.0));
    }
}
