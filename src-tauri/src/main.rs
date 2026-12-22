#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod claude;
mod clips;
mod files;
mod mixer;
mod shell;
mod system;

use std::sync::{mpsc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewWindow};
use tauri_plugin_autostart::ManagerExt;
use windows::Win32::Foundation::POINT;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

#[derive(Clone, Copy, serde::Deserialize)]
struct Rect { x: f64, y: f64, w: f64, h: f64 }

#[derive(Default)]
struct Hit(Mutex<Vec<Rect>>);

/// Where the user wants the island: which edge, and whether it goes to the monitor in use.
#[derive(Clone, Copy, Default)]
struct Spot { bottom: bool, follow: bool }

#[derive(Default)]
struct Place(Mutex<Spot>);

struct Worker(Mutex<mpsc::Sender<system::Cmd>>);
struct Usage(Mutex<mpsc::Sender<()>>);

#[tauri::command]
fn claude_refresh(usage: State<Usage>) {
    let _ = usage.0.lock().unwrap().send(());
}

#[tauri::command]
fn hit(state: State<Hit>, rects: Vec<Rect>) {
    *state.0.lock().unwrap() = rects;
}

#[tauri::command]
fn control(worker: State<Worker>, cmd: system::Cmd) {
    let _ = worker.0.lock().unwrap().send(cmd);
}

#[tauri::command]
fn place(window: WebviewWindow, bottom: bool, follow: bool) -> tauri::Result<()> {
    *window.state::<Place>().0.lock().unwrap() = Spot { bottom, follow };
    settle(&window)
}

/// Puts the window where it belongs now.
fn settle(window: &WebviewWindow) -> tauri::Result<()> {
    let spot = *window.state::<Place>().0.lock().unwrap();
    let mut monitor = None;
    let mut p = POINT::default();
    if spot.follow && unsafe { GetCursorPos(&mut p) }.is_ok() {
        monitor = window.monitor_from_point(p.x as f64, p.y as f64)?;
    }
    if monitor.is_none() {
        monitor = window.primary_monitor()?;
    }
    let Some(m) = monitor else { return Ok(()) };
    let area = m.work_area();
    // The window takes the new monitor's scale once it gets there, so its size there is what counts.
    let ratio = m.scale_factor() / window.scale_factor()?;
    let size = window.outer_size()?;
    let (w, h) = ((size.width as f64 * ratio).round() as i32, (size.height as f64 * ratio).round() as i32);
    let x = area.position.x + (area.size.width as i32 - w) / 2;
    let y = if spot.bottom { area.position.y + area.size.height as i32 - h } else { area.position.y };
    let target = PhysicalPosition::new(x, y);
    if window.outer_position()? == target {
        return Ok(());
    }
    window.set_position(target)
}

#[tauri::command]
fn autostart(app: AppHandle, set: Option<bool>) -> Result<bool, String> {
    let manager = app.autolaunch();
    match set {
        Some(true) => manager.enable().map_err(|e| e.to_string())?,
        Some(false) => manager.disable().map_err(|e| e.to_string())?,
        None => {}
    }
    manager.is_enabled().map_err(|e| e.to_string())
}

/// Keyboard focus is off so the island never steals it, except while a text field is in use.
#[tauri::command]
fn focusable(window: WebviewWindow, on: bool) -> tauri::Result<()> {
    window.set_focusable(on)?;
    if on {
        window.set_focus()?;
    }
    Ok(())
}

/// The page says what is on screen, so nothing is measured for nobody.
#[tauri::command]
fn watching(bars: bool, stats: bool, mixer: bool) {
    mixer::SHOWN.store(mixer, std::sync::atomic::Ordering::Relaxed);
    audio::SHOWN.store(bars, std::sync::atomic::Ordering::Relaxed);
    system::STATS.store(stats, std::sync::atomic::Ordering::Relaxed);
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0)
}

fn contains(r: &Rect, x: f64, y: f64, pad: f64) -> bool {
    x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad
}

/// The window is bigger than the island, so it lets clicks through everywhere else.
/// It also reports clicks outside the island and hides over full screen apps.
fn watch_pointer(window: WebviewWindow) {
    std::thread::spawn(move || {
        let (mut ignoring, mut was_down, mut drag_from_outside, mut hidden) = (false, false, false, false);
        // A swipe that starts on the closed island still belongs to it after leaving its edges.
        let mut swiping = false;
        // Asking the window for its place goes through the UI thread, so it is kept for a while.
        let mut geometry = None;
        let (mut measured, mut checked) = (Instant::now(), Instant::now());
        let mut wait = Duration::from_millis(30);
        loop {
            std::thread::sleep(wait);
            if checked.elapsed() >= Duration::from_secs(1) {
                checked = Instant::now();
                let full = unsafe { SHQueryUserNotificationState() }
                    .map(|s| s == QUNS_BUSY || s == QUNS_RUNNING_D3D_FULL_SCREEN || s == QUNS_PRESENTATION_MODE)
                    .unwrap_or(false);
                if full != hidden {
                    hidden = full;
                    audio::HIDDEN.store(full, std::sync::atomic::Ordering::Relaxed);
                    let _ = if full { window.hide() } else { window.show() };
                }
            }
            if hidden {
                wait = Duration::from_millis(500);
                continue;
            }
            let mut p = POINT::default();
            if unsafe { GetCursorPos(&mut p) }.is_err() {
                continue;
            }
            if geometry.is_none() || measured.elapsed() >= Duration::from_millis(500) {
                measured = Instant::now();
                // Monitors come and go, change resolution or move the taskbar. Never move it mid use.
                let in_use = was_down || window.state::<Hit>().0.lock().unwrap().iter().any(|r| r.h > 60.0);
                if !in_use {
                    let _ = settle(&window);
                }
                geometry = window.outer_position().ok().zip(window.scale_factor().ok());
            }
            let Some((origin, scale)) = geometry else { continue };
            let x = (p.x - origin.x) as f64 / scale;
            let y = (p.y - origin.y) as f64 / scale;
            let rects = window.state::<Hit>().0.lock().unwrap().clone();
            let over = rects.iter().any(|r| contains(r, x, y, 0.0));
            let near = rects.iter().any(|r| contains(r, x, y, 48.0));
            let down = unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) } < 0;
            if down && !was_down {
                drag_from_outside = !near;
                swiping = over && rects.iter().all(|r| r.h <= 80.0);
                if !over {
                    let _ = window.emit("outside", ());
                }
            }
            if !down {
                drag_from_outside = false;
                swiping = false;
            }
            was_down = down;
            // Quick while the pointer is close, a button is held or the island is open.
            let busy = down || rects.iter().any(|r| r.h > 60.0 || contains(r, x, y, 200.0));
            wait = Duration::from_millis(if busy { 30 } else { 90 });
            // A button held down that started elsewhere may be a file being dragged in.
            let ignore = !(over || swiping || (drag_from_outside && near));
            if ignore != ignoring && window.set_ignore_cursor_events(ignore).is_ok() {
                ignoring = ignore;
                let _ = window.emit("pointer", !ignore);
            }
        }
    });
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_, _, _| {}))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .manage(Hit::default())
        .manage(Place::default())
        .invoke_handler(tauri::generate_handler![
            hit, control, claude_refresh, place, autostart, quit, focusable, watching, shell::action,
            shell::open_path, shell::reveal_path, shell::drag_out, shell::copy_text, shell::alarm,
            clips::copy_image, clips::pin_image, files::thumb, files::zip_files, files::share_files
        ])
        .setup(|app| {
            let window = app.get_webview_window("main").expect("main window");
            settle(&window)?;
            window.show()?;

            let (tx, rx) = mpsc::channel();
            app.manage(Worker(Mutex::new(tx)));
            system::start(app.handle().clone(), rx);
            audio::start(app.handle().clone());
            app.manage(Usage(Mutex::new(claude::start(app.handle().clone()))));
            watch_pointer(window);

            let exit = MenuItem::with_id(app, "exit", "Sair da Ilha", true, None::<&str>)?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("icon").clone())
                .tooltip("Ilha")
                .menu(&Menu::with_items(app, &[&exit])?)
                .on_menu_event(|app, event| {
                    if event.id() == "exit" {
                        app.exit(0)
                    }
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Ilha");
}
