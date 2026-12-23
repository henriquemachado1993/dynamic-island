//! The dark layer over each screen where the area is chosen. While recording, it becomes only the frame around it.

use super::source::{Area, Target};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::WindowsAndMessaging::*;

/// The dark layer covers the whole screen, which looks like a game or a film to Windows. It is neither.
pub static OPEN: AtomicBool = AtomicBool::new(false);
const PREFIX: &str = "capture-";
/// The frame stands this far outside the area, in pixels.
const FRAME: u32 = 4;

#[derive(Clone, Copy, Default, PartialEq, Debug, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Reach { #[default] Part, Window, Screen }

struct Cover { label: String, monitor: isize, origin: (i32, i32), size: (u32, u32) }

#[derive(Default)]
pub struct Choice {
    reach: Reach,
    covers: Vec<Cover>,
    pub target: Option<Target>,
    /// Where the chosen area begins on the whole desktop, and its size.
    pub place: Option<(i32, i32, u32, u32)>,
}

#[derive(Default)]
pub struct Choosing(pub Mutex<Choice>);

/// What was chosen, for the island and for every screen to show.
#[derive(serde::Serialize, Clone, Default)]
pub struct Chosen { label: String, area: Option<Area>, title: String }

#[derive(serde::Serialize)]
pub struct Found { id: isize, x: i32, y: i32, w: u32, h: u32, title: String }

fn cursor() -> POINT {
    let mut at = POINT::default();
    let _ = unsafe { GetCursorPos(&mut at) };
    at
}

/// Leaves a window of the island out of pictures and videos, or lets it in again.
pub fn hide_from_captures(window: &WebviewWindow, on: bool) {
    if let Ok(handle) = window.hwnd() {
        let _ = unsafe { SetWindowDisplayAffinity(HWND(handle.0 as _), if on { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE }) };
    }
}

fn island(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

/// The island goes above the dark layer, or its buttons could not be used.
fn raise(window: &WebviewWindow) {
    if let Ok(handle) = window.hwnd() {
        let _ = unsafe { SetWindowPos(HWND(handle.0 as _), Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE) };
    }
}

/// One for each screen. It never takes the keyboard, so an open menu stays open to be captured.
pub fn open(app: &AppHandle, reach: Reach) -> tauri::Result<()> {
    let choosing = app.state::<Choosing>();
    {
        let mut choice = choosing.0.lock().unwrap();
        let is_open = !choice.covers.is_empty();
        if choice.reach != reach || !is_open {
            (choice.target, choice.place) = (None, None);
        }
        choice.reach = reach;
        if is_open {
            drop(choice);
            app.emit("capture_reach", reach)?;
            return Ok(());
        }
    }
    let Some(island) = island(app) else { return Ok(()) };
    hide_from_captures(&island, true);
    OPEN.store(true, Ordering::Relaxed);
    let mut covers = vec![];
    for (i, monitor) in island.available_monitors()?.into_iter().enumerate() {
        let (origin, size) = (*monitor.position(), *monitor.size());
        let middle = POINT { x: origin.x + size.width as i32 / 2, y: origin.y + size.height as i32 / 2 };
        covers.push(Cover { label: format!("{PREFIX}{i}"), monitor: unsafe { MonitorFromPoint(middle, MONITOR_DEFAULTTONEAREST) }.0 as isize, origin: (origin.x, origin.y), size: (size.width, size.height) });
    }
    let places: Vec<_> = covers.iter().map(|cover| (cover.label.clone(), cover.origin, cover.size)).collect();
    choosing.0.lock().unwrap().covers = covers;
    for (label, origin, size) in places {
        let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("capture.html".into()))
            .title("Dynamic Island").decorations(false).transparent(true).shadow(false).resizable(false).maximizable(false).minimizable(false)
            .always_on_top(true).skip_taskbar(true).focused(false).focusable(false).visible(false).build()?;
        hide_from_captures(&window, true);
        window.set_position(PhysicalPosition::new(origin.0, origin.1))?;
        window.set_size(PhysicalSize::new(size.0, size.1))?;
        // The screen it lands on may have another scale, which changes its size on the way.
        window.set_position(PhysicalPosition::new(origin.0, origin.1))?;
    }
    Ok(())
}

/// The page is drawn: only now it can be seen.
#[tauri::command]
pub fn cover_ready(app: AppHandle, window: WebviewWindow, choosing: State<Choosing>) -> tauri::Result<Reach> {
    let reach = choosing.0.lock().unwrap().reach;
    window.show()?;
    if let Some(island) = island(&app) {
        raise(&island);
    }
    Ok(reach)
}

fn destroy(app: &AppHandle, covers: Vec<Cover>) {
    for cover in covers {
        if let Some(window) = app.get_webview_window(&cover.label) {
            let _ = window.destroy();
        }
    }
}

pub fn close(app: &AppHandle) {
    let covers = std::mem::take(&mut app.state::<Choosing>().0.lock().unwrap().covers);
    destroy(app, covers);
    OPEN.store(false, Ordering::Relaxed);
}

/// Everything back as it was before choosing.
pub fn leave(app: &AppHandle) {
    close(app);
    if let Some(island) = island(app) {
        hide_from_captures(&island, false);
    }
}

fn tell(app: &AppHandle, chosen: Chosen) {
    let _ = app.emit("capture_chosen", chosen);
}

#[tauri::command]
pub fn choose_part(app: AppHandle, window: WebviewWindow, choosing: State<Choosing>, area: Option<Area>) {
    {
        let mut choice = choosing.0.lock().unwrap();
        let Some(cover) = choice.covers.iter().find(|cover| cover.label == window.label()) else { return };
        let (monitor, origin) = (cover.monitor, cover.origin);
        choice.target = area.map(|area| Target::Screen { monitor, area: Some(area) });
        choice.place = area.map(|area| (origin.0 + area.x as i32, origin.1 + area.y as i32, area.w, area.h));
    }
    tell(&app, Chosen { label: window.label().into(), area, title: String::new() });
}

#[tauri::command]
pub fn choose_screen(app: AppHandle, window: WebviewWindow, choosing: State<Choosing>) {
    let size = {
        let mut choice = choosing.0.lock().unwrap();
        let Some(cover) = choice.covers.iter().find(|cover| cover.label == window.label()) else { return };
        let (monitor, origin, size) = (cover.monitor, cover.origin, cover.size);
        choice.target = Some(Target::Screen { monitor, area: None });
        choice.place = Some((origin.0, origin.1, size.0, size.1));
        size
    };
    tell(&app, Chosen { label: window.label().into(), area: Some(Area { x: 0, y: 0, w: size.0, h: size.1 }), title: String::new() });
}

/// The screen with the pointer, without asking anything.
pub fn screen_in_use(app: &AppHandle) -> tauri::Result<(Target, (i32, i32, u32, u32))> {
    let at = cursor();
    let monitor = unsafe { MonitorFromPoint(at, MONITOR_DEFAULTTONEAREST) }.0 as isize;
    let place = match app.monitor_from_point(at.x as f64, at.y as f64)? {
        Some(found) => (found.position().x, found.position().y, found.size().width, found.size().height),
        None => (0, 0, 0, 0),
    };
    Ok((Target::Screen { monitor, area: None }, place))
}

/* ---------- windows ---------- */

fn bounds(window: HWND) -> Option<RECT> {
    let mut place = RECT::default();
    unsafe { DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &mut place as *mut _ as _, std::mem::size_of::<RECT>() as u32) }.ok()?;
    (place.right - place.left > 40 && place.bottom - place.top > 40).then_some(place)
}

unsafe extern "system" fn look(window: HWND, found: LPARAM) -> windows::core::BOOL {
    let found = unsafe { &mut *(found.0 as *mut (POINT, Option<HWND>)) };
    let (mut owner, mut cloaked) = (0u32, 0u32);
    unsafe {
        GetWindowThreadProcessId(window, Some(&mut owner));
        let _ = DwmGetWindowAttribute(window, DWMWA_CLOAKED, &mut cloaked as *mut _ as _, 4);
        let is_seen = IsWindowVisible(window).as_bool() && !IsIconic(window).as_bool() && cloaked == 0 && owner != GetCurrentProcessId();
        let is_real = GetWindowTextLengthW(window) > 0 && GetWindowLongW(window, GWL_EXSTYLE) as u32 & (WS_EX_TRANSPARENT.0 | WS_EX_TOOLWINDOW.0) == 0;
        let is_under = bounds(window).is_some_and(|r| (r.left..r.right).contains(&found.0.x) && (r.top..r.bottom).contains(&found.0.y));
        if is_seen && is_real && is_under {
            found.1 = Some(window);
        }
    }
    found.1.is_none().into()
}

/// The first window under the pointer, counted from the corner of this screen.
#[tauri::command]
pub fn window_under(window: WebviewWindow, choosing: State<Choosing>) -> Option<Found> {
    let origin = choosing.0.lock().unwrap().covers.iter().find(|cover| cover.label == window.label())?.origin;
    let mut found = (cursor(), None::<HWND>);
    let _ = unsafe { EnumWindows(Some(look), LPARAM(&mut found as *mut _ as isize)) };
    let handle = found.1?;
    let place = bounds(handle)?;
    let mut title = [0u16; 200];
    let length = unsafe { GetWindowTextW(handle, &mut title) }.max(0) as usize;
    Some(Found { id: handle.0 as isize, x: place.left - origin.0, y: place.top - origin.1, w: (place.right - place.left) as u32, h: (place.bottom - place.top) as u32, title: String::from_utf16_lossy(&title[..length]) })
}

#[tauri::command]
pub fn choose_window(app: AppHandle, window: WebviewWindow, choosing: State<Choosing>, id: isize) {
    let Some(place) = bounds(HWND(id as _)) else { return };
    let mut title = [0u16; 200];
    let length = unsafe { GetWindowTextW(HWND(id as _), &mut title) }.max(0) as usize;
    let size = ((place.right - place.left) as u32, (place.bottom - place.top) as u32);
    {
        let mut choice = choosing.0.lock().unwrap();
        choice.target = Some(Target::Window(id));
        choice.place = Some((place.left, place.top, size.0, size.1));
    }
    tell(&app, Chosen { label: window.label().into(), area: Some(Area { x: 0, y: 0, w: size.0, h: size.1 }), title: String::from_utf16_lossy(&title[..length]) });
}

/* ---------- the frame ---------- */

/// Leaves only a frame around the area being recorded, which lets every click through.
pub fn become_frame(app: &AppHandle) -> tauri::Result<()> {
    let (label, place) = {
        let choice = app.state::<Choosing>();
        let choice = choice.0.lock().unwrap();
        let Some(Target::Screen { monitor, area: Some(_) }) = choice.target else {
            drop(choice);
            close(app);
            return Ok(());
        };
        (choice.covers.iter().find(|cover| cover.monitor == monitor).map(|cover| cover.label.clone()), choice.place)
    };
    let covers = std::mem::take(&mut app.state::<Choosing>().0.lock().unwrap().covers);
    let (kept, others): (Vec<_>, Vec<_>) = covers.into_iter().partition(|cover| Some(&cover.label) == label.as_ref());
    app.state::<Choosing>().0.lock().unwrap().covers = kept;
    destroy(app, others);
    if let Some((window, (x, y, w, h))) = label.and_then(|label| app.get_webview_window(&label)).zip(place) {
        window.set_ignore_cursor_events(true)?;
        window.emit("capture_frame", ())?;
        window.set_size(PhysicalSize::new(w + FRAME * 2, h + FRAME * 2))?;
        window.set_position(PhysicalPosition::new(x - FRAME as i32, y - FRAME as i32))?;
    }
    OPEN.store(false, Ordering::Relaxed);
    Ok(())
}
