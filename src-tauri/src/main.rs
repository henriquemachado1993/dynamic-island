#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agent_hooks;
mod agent_limits;
mod agent_log;
mod agent_pipe;
mod agents;
mod audio;
mod bluetooth;
mod brightness;
mod browser_tabs;
mod capture;
mod chat_apps;
mod checkup;
mod claude;
mod clean_up;
mod clips;
mod copied;
mod delivery;
mod device_tree;
mod device_user;
mod downloads;
mod files;
mod games;
mod gaze;
mod git_state;
mod github;
mod footprint;
mod gpu;
mod hardware;
mod helper_install;
mod installed;
mod internet;
mod location;
mod media_sites;
mod media_source;
mod messages;
mod notification_site;
mod mixer;
mod own_path;
mod ping;
mod permission_rules;
mod pipe_owner;
mod place;
mod polling;
mod ports;
mod power;
mod problem_log;
mod quiet_run;
mod radios;
mod random;
mod restart;
mod rick;
mod shell;
mod shortcut;
mod sound_output;
mod system;
mod updates;
mod windows_color;

use place::{settle, Place};
use std::sync::atomic::Ordering;
use std::sync::{mpsc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewWindow};
use tauri_plugin_autostart::ManagerExt;
use windows::Win32::Foundation::POINT;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_BUSY, QUNS_NOT_PRESENT, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

#[derive(Clone, Copy, serde::Deserialize)]
struct Rect { x: f64, y: f64, w: f64, h: f64 }

#[derive(Default)]
struct Hit(Mutex<Vec<Rect>>);

struct Worker(Mutex<mpsc::Sender<system::Cmd>>);
struct Usage(Mutex<mpsc::Sender<bool>>);
struct CardWatch(Mutex<mpsc::Sender<bool>>);

#[tauri::command]
fn claude_limits(usage: State<Usage>, wanted: bool) {
    let _ = usage.0.lock().unwrap().send(wanted);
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
fn autostart(app: AppHandle, set: Option<bool>) -> Result<bool, String> {
    let manager = app.autolaunch();
    match set {
        Some(true) => manager.enable().map_err(|e| e.to_string())?,
        Some(false) => manager.disable().map_err(|e| e.to_string())?,
        None => {}
    }
    manager.is_enabled().map_err(|e| e.to_string())
}

/// The page says what is on screen, so nothing is measured for nobody.
#[tauri::command]
fn watching(card: State<CardWatch>, hardware: State<hardware::Hardware>, bars: bool, stats: bool, mixer: bool) {
    mixer::SHOWN.store(mixer, Ordering::Relaxed);
    audio::SHOWN.store(bars, Ordering::Relaxed);
    if system::STATS.swap(stats, Ordering::Relaxed) != stats {
        let _ = card.0.lock().unwrap().send(stats);
        hardware.show(stats);
    }
}

struct TrayEntries { show: MenuItem<tauri::Wry>, exit: MenuItem<tauri::Wry> }

/// The page knows the user's language, so it names the tray's entries.
#[tauri::command]
fn name_tray(entries: State<TrayEntries>, show: String, exit: String) -> tauri::Result<()> {
    entries.show.set_text(show)?;
    entries.exit.set_text(exit)
}

/// Brings back an island that was pushed out of the way.
fn call_back(app: &AppHandle) {
    let _ = app.emit("called", ());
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
        let (mut ignoring, mut was_down, mut drag_from_outside, mut hidden, mut away) = (false, false, false, false, false);
        // A swipe that starts on the closed island still belongs to it after leaving its edges.
        let mut swiping = false;
        // Asking the window for its place goes through the UI thread, so it is kept for a while.
        let mut geometry = None;
        let mut far = false;
        let (mut measured, mut checked) = (Instant::now(), Instant::now());
        let mut wait = Duration::from_millis(30);
        let mut game = games::GameWatch::default();
        let mut gaze = gaze::Gaze::default();
        loop {
            std::thread::sleep(wait);
            if checked.elapsed() >= Duration::from_secs(1) {
                checked = Instant::now();
                game.look(window.app_handle());
                let screen = unsafe { SHQueryUserNotificationState() };
                // Locked, or with a screen saver, nobody sees the island: what moves only to be seen can stop.
                let is_away = matches!(screen, Ok(QUNS_NOT_PRESENT));
                if is_away != away {
                    away = is_away;
                    let _ = window.emit("away", away);
                }
                let full = if capture::overlay::OPEN.load(Ordering::Relaxed) { hidden } else { screen
                    .map(|s| s == QUNS_BUSY || s == QUNS_RUNNING_D3D_FULL_SCREEN || s == QUNS_PRESENTATION_MODE)
                    .unwrap_or(false) };
                power::look(window.app_handle(), game.is_playing(), full);
                if full != hidden {
                    hidden = full;
                    audio::HIDDEN.store(full, Ordering::Relaxed);
                    let _ = window.emit("covered", full);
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
            if geometry.is_none() || measured.elapsed() >= Duration::from_millis(if far { 2000 } else { 500 }) {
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
            gaze.look(&window, rects.iter().any(|r| contains(r, x, y, gaze::SEES_WITHIN)), x, y);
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
            // Coming closer, the place is asked again at once: it may be two seconds old.
            if far && busy {
                geometry = None;
            }
            far = !busy;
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
    if std::env::args().any(|a| a == agent_hooks::HOOK_FLAG) {
        return agent_pipe::relay_event(std::env::args().any(|a| a == agent_hooks::CODEX_WORD));
    }
    let context = tauri::generate_context!();
    if std::env::args().any(|a| a == clean_up::CLEAN_UP_FLAG) {
        rick::forget_keys();
        rick::voice::clean_up(&context.config().identifier);
        return clean_up::clean_up();
    }
    if let Some(at) = std::env::args().position(|a| a == rick::voice::ears::EARS_FLAG) {
        return rick::voice::ears::run(&std::env::args().skip(at + 1).collect::<Vec<_>>());
    }
    if let Some(at) = std::env::args().position(|a| a == rick::voice::speech::supertonic::MOUTH_FLAG) {
        return rick::voice::speech::supertonic::run(&std::env::args().skip(at + 1).collect::<Vec<_>>());
    }
    if let Some(at) = std::env::args().position(|a| a == rick::hunch::HUNCH_FLAG) {
        return rick::hunch::run(&std::env::args().skip(at + 1).collect::<Vec<_>>());
    }
    problem_log::watch_panics();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| call_back(app)))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Found::default())
        .manage(Hit::default())
        .manage(rick::Rick::default())
        .manage(rick::voice::Voice::default())
        .manage(rick::hunch::commands::Hunch::default())
        .manage(rick::connections::commands::SigningIn::default())
        .manage(Place::default())
        .manage(power::Power::default())
        .manage(capture::overlay::Choosing::default())
        .manage(capture::commands::Recording::default())
        .manage(capture::marking::Marking::default())
        .invoke_handler(tauri::generate_handler![
            rick::hunch::commands::rick_hunch_models, rick::hunch::commands::rick_hunch_get, rick::hunch::commands::rick_hunch_remove, rick::hunch::commands::rick_hunch_open, rick::hunch::commands::rick_hunch_close, rick::hunch::commands::rick_hunch,
            gaze::rick_gaze, rick::rick_ask, rick::at_once::rick_open_at_once, rick::at_once::rick_opens_what, rick::sight::rick_click_at_once, rick::rick_always, rick::rick_always_forget, rick::rick_wake, rick::rick_forget_talk, rick::rick_tell_order, rick::rick_is_secret, rick::rick_past, rick::rick_computer, rick::rick_hear_anew, rick::rick_past_forget, rick::connections::commands::rick_connection_look, rick::connections::commands::rick_connection_try, rick::connections::commands::rick_connection_key, rick::connections::commands::rick_connection_move, rick::connections::commands::rick_connection_sign_in, rick::connections::commands::rick_connection_stop, rick::rick_goes_on, rick::rick_join, rick::rick_reply, rick::rick_stop, rick::rick_undo, rick::voice::rick_voice, rick::voice::rick_voice_get, rick::voice::rick_voice_stop_getting, rick::voice::rick_voice_remove, rick::voice::rick_voice_try, rick::voice::rick_listen, rick::voice::rick_deaf, rick::voice::speech::commands::rick_say, rick::voice::speech::commands::rick_speech, rick::voice::speech::commands::rick_speech_get, rick::voice::speech::commands::rick_speech_remove, rick::voice::speech::commands::rick_speech_try, rick::voice::rick_quiet, rick::voice::rick_pause, rick::voice::rick_cue, rick::voice::open_voices, rick::rick_free_on, rick::rick_free_off, rick::rick_free_left, rick::rick_minds, rick::rick_test, rick::rick_key, rick::rick_ollama_plan, rick::rick_ollama_prepare, rick::rick_ollama_stop,
            hit, control, name_tray, claude_limits, checkup::checkup, helper_install::install_helper, helper_install::install_left, helper_install::install_go_on, helper_install::install_stop, checkup::sign_in_helper, checkup::helper_page, github::github_watch, github::github_open, github::github_rerun, github::github_mark_read, place::place, place::carry, hardware::hardware, hardware::eject, hardware::open_drive,
            radios::radios, radios::switch_radio, brightness::read_brightness, brightness::set_brightness, ping::ping_watch, power::power_switching, power::power_plans, power::use_plan, power::remove_ultimate, power::unlock_ultimate, restart::restart_pending, internet::internet, windows_color::windows_color, git_state::branch_of,
            footprint::footprint_watch, footprint::footprint_disk, footprint::footprint_free_model, ports::ports_watch, ports::open_port, ports::stop_port, sound_output::sound_outputs, sound_output::use_sound_output, problem_log::switch_problem_log, problem_log::note_problem, problem_log::problem_log_size, problem_log::copy_problem_log, problem_log::open_problem_log, problem_log::delete_problem_log, updates::can_update, updates::look_for_update, updates::install_update, autostart, quit, shortcut::focusable, shortcut::shortcut, watching, shell::action,
            shell::open_path, shell::reveal_path, shell::drag_out, shell::copy_text, shell::open_link, shell::alarm, shell::chime,
            agents::agent_answer, agent_log::follow::follow_agents, agent_limits::agent_limits, agent_hooks::agent_hooks, location::where_am_i, location::location_privacy, messages::read_messages, messages::open_message, messages::notification_privacy, clips::copy_image, clips::pin_image, files::thumb, files::zip_files, files::share_files,
            capture::commands::choose_area, capture::commands::leave_choosing, capture::commands::choose_this_screen, capture::commands::take_photo, capture::commands::start_recording, capture::commands::pause_recording, capture::commands::recording_microphone,
            capture::commands::stop_recording, capture::commands::recover_recording, capture::commands::copy_capture, capture::commands::cut_video, capture::commands::make_gif, capture::commands::video_strip, capture::marking::open_marking, capture::marking::marking_picture, capture::marking::save_marked, capture::marking::show_marking, capture::marking::close_marking, capture::commands::read_words, capture::commands::pick_folder,
            capture::overlay::cover_ready, capture::overlay::choose_part, capture::overlay::choose_window, capture::overlay::choose_screen, capture::overlay::window_under
        ])
        .setup(|app| {
            rick::start(app.handle());
            let window = app.get_webview_window("main").expect("main window");
            settle(&window)?;
            window.show()?;

            let (tx, rx) = mpsc::channel();
            app.manage(Worker(Mutex::new(tx)));
            system::start(app.handle().clone(), rx);
            audio::start(app.handle().clone());
            own_path::correct_old_paths(app.handle().clone());
            agents::start(app.handle().clone());
            agent_log::start(app.handle().clone());
            messages::start(app.handle().clone());
            app.manage(Usage(Mutex::new(claude::start(app.handle().clone()))));
            app.manage(github::start(app.handle().clone()));
            app.manage(CardWatch(Mutex::new(gpu::start(app.handle().clone()))));
            app.manage(hardware::start(app.handle().clone()));
            app.manage(brightness::start(app.handle().clone()));
            app.manage(ping::start(app.handle().clone()));
            app.manage(ports::start(app.handle().clone()));
            app.manage(footprint::start(app.handle().clone()));
            internet::start(app.handle().clone());
            windows_color::start(app.handle().clone());
            app.manage(shortcut::start(app.handle().clone(), window.hwnd()?.0 as isize));
            watch_pointer(window);

            let show = MenuItem::with_id(app, "show", "Dynamic Island", true, None::<&str>)?;
            let exit = MenuItem::with_id(app, "exit", "Dynamic Island", true, None::<&str>)?;
            app.manage(TrayEntries { show: show.clone(), exit: exit.clone() });
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("icon").clone())
                .tooltip(format!("Dynamic Island {}", app.package_info().version))
                .menu(&Menu::with_items(app, &[&show, &exit])?)
                .on_menu_event(|app, event| {
                    match event.id().as_ref() {
                        "show" => call_back(app),
                        "exit" => app.exit(0),
                        _ => {}
                    }
                })
                .build(app)?;
            Ok(())
        })
        .build(context)
        .expect("error while running Dynamic Island")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                capture::commands::leave(app);
                power::leave(app);
                rick::leave(app);
            }
        });
}
