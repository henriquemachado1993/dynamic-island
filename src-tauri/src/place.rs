//! Where the window goes: one of six places on the edge of a monitor, chosen in the settings or by dragging.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow};
use windows::Win32::Foundation::POINT;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_RBUTTON};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

/// While it is being dragged nothing else moves the window.
pub static CARRIED: AtomicBool = AtomicBool::new(false);
/// As often as the fastest screens draw.
const STEP: Duration = Duration::from_millis(5);

#[derive(Clone, Copy, Default, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Side { Left, #[default] Center, Right }

/// Where the user wants the island: which edge and side, and whether it goes to the monitor in use.
#[derive(Clone, Copy, Default)]
struct Spot { bottom: bool, side: Side, follow: bool }

#[derive(Default)]
pub struct Place(Mutex<Spot>);

#[tauri::command]
pub fn place(window: WebviewWindow, bottom: bool, side: Side, follow: bool) -> tauri::Result<PhysicalPosition<i32>> {
    *window.state::<Place>().0.lock().unwrap() = Spot { bottom, side, follow };
    CARRIED.store(false, Ordering::Relaxed);
    settle(&window)?;
    window.outer_position()
}

fn cursor() -> Option<POINT> {
    let mut point = POINT::default();
    unsafe { GetCursorPos(&mut point) }.is_ok().then_some(point)
}

fn monitor_for(window: &WebviewWindow, spot: Spot) -> tauri::Result<Option<Monitor>> {
    if let Some(p) = spot.follow.then(cursor).flatten() {
        if let Some(monitor) = window.monitor_from_point(p.x as f64, p.y as f64)? {
            return Ok(Some(monitor));
        }
    }
    window.primary_monitor()
}

fn corner(start: PhysicalPosition<i32>, area: PhysicalSize<u32>, size: (i32, i32), spot: Spot) -> PhysicalPosition<i32> {
    let (spare_x, spare_y) = (area.width as i32 - size.0, area.height as i32 - size.1);
    let x = match spot.side { Side::Left => 0, Side::Center => spare_x / 2, Side::Right => spare_x };
    PhysicalPosition::new(start.x + x, start.y + if spot.bottom { spare_y } else { 0 })
}

/// Puts the window where it belongs now.
pub fn settle(window: &WebviewWindow) -> tauri::Result<()> {
    if CARRIED.load(Ordering::Relaxed) {
        return Ok(());
    }
    let spot = *window.state::<Place>().0.lock().unwrap();
    let Some(monitor) = monitor_for(window, spot)? else { return Ok(()) };
    let area = monitor.work_area();
    // The window takes the new monitor's scale once it gets there, so its size there is what counts.
    let ratio = monitor.scale_factor() / window.scale_factor()?;
    let size = window.outer_size()?;
    let size = ((size.width as f64 * ratio).round() as i32, (size.height as f64 * ratio).round() as i32);
    let target = corner(area.position, area.size, size, spot);
    if window.outer_position()? == target {
        return Ok(());
    }
    window.set_position(target)
}

/// The place closest to a point: each side takes a third of the screen, each edge a half.
fn nearest(x: f64, y: f64) -> (bool, Side) {
    let side = if x < 1.0 / 3.0 { Side::Left } else if x > 2.0 / 3.0 { Side::Right } else { Side::Center };
    (y > 0.5, side)
}

#[derive(serde::Serialize, Clone)]
struct Dropped { bottom: bool, side: Side, x: i32, y: i32 }

/// Takes the window along with the pointer until the right button is let go, then tells the page the closest place.
#[tauri::command]
pub fn carry(window: WebviewWindow) {
    if CARRIED.swap(true, Ordering::Relaxed) {
        return;
    }
    std::thread::spawn(move || {
        let start = cursor().zip(window.outer_position().ok());
        if let Some((from, origin)) = start {
            let mut last = from;
            while unsafe { GetAsyncKeyState(VK_RBUTTON.0 as i32) } < 0 {
                std::thread::sleep(STEP);
                let Some(now) = cursor() else { continue };
                if (now.x, now.y) != (last.x, last.y) {
                    last = now;
                    let _ = window.set_position(PhysicalPosition::new(origin.x + now.x - from.x, origin.y + now.y - from.y));
                }
            }
            if let Ok(Some(monitor)) = window.monitor_from_point(last.x as f64, last.y as f64) {
                let area = monitor.work_area();
                let part = |at: i32, start: i32, length: u32| (at - start) as f64 / length.max(1) as f64;
                let (bottom, side) = nearest(part(last.x, area.position.x, area.size.width), part(last.y, area.position.y, area.size.height));
                // The page answers with `place`, which lets go of the window.
                let left = window.outer_position().unwrap_or(origin);
                let _ = window.emit("dropped", Dropped { bottom, side, x: left.x, y: left.y });
                return;
            }
        }
        CARRIED.store(false, Ordering::Relaxed);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_place_touches_its_edge_and_side() {
        let at = |bottom, side| corner(PhysicalPosition::new(100, 50), PhysicalSize::new(2560, 1400), (1360, 800), Spot { bottom, side, follow: false });
        assert_eq!(at(false, Side::Left), PhysicalPosition::new(100, 50));
        assert_eq!(at(false, Side::Center), PhysicalPosition::new(700, 50));
        assert_eq!(at(true, Side::Right), PhysicalPosition::new(1300, 650));
    }

    #[test]
    fn dropped_anywhere_it_goes_to_the_closest_place() {
        assert_eq!(nearest(0.1, 0.4), (false, Side::Left));
        assert_eq!(nearest(0.5, 0.9), (true, Side::Center));
        assert_eq!(nearest(1.2, -0.1), (false, Side::Right));
    }
}
