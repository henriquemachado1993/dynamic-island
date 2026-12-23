//! Messages from chat apps, taken from the notifications Windows already shows.
//! Off until the user turns it on. Other apps' notifications are dropped right here.

use crate::chat_apps::{chat_app, read_said, ChatApp};
use crate::media_source::{browser_windows, is_browser};
use crate::notification_site::site_of;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::core::{w, Result, HSTRING, PCWSTR};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::{IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOWNORMAL};
use windows::UI::Notifications::Management::{UserNotificationListener, UserNotificationListenerAccessStatus};
use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds, UserNotification};

static READING: AtomicBool = AtomicBool::new(false);
static CURRENT: Mutex<Vec<Message>> = Mutex::new(Vec::new());
/// Windows only announces new notifications to packaged apps, so the list is read again and again.
const PAUSE: Duration = Duration::from_millis(1200);

#[derive(Clone, PartialEq, serde::Serialize)]
struct Message {
    id: u32,
    app: &'static str,
    sender: String,
    text: String,
    /// Unix time in milliseconds.
    at: i64,
    #[serde(skip)]
    app_id: String,
    #[serde(skip)]
    from_site: bool,
}

/// Windows may write its record a moment after it shows the notification.
const SITE_TRIES: u8 = 5;

/// The site of each notification never changes. While it is not found, how many times it was looked for.
type KnownSites = HashMap<u32, std::result::Result<String, u8>>;

fn known_site(sites: &mut KnownSites, id: u32, look: impl Fn(u32) -> Option<String>) -> &str {
    let site = sites.entry(id).or_insert(Err(0));
    if let Err(tries) = *site {
        if tries < SITE_TRIES {
            *site = look(id).ok_or(tries + 1);
        }
    }
    site.as_deref().unwrap_or_default()
}

fn read_message(notification: &UserNotification, sites: &mut KnownSites) -> Result<Option<Message>> {
    let id = notification.Id()?;
    let app = notification.AppInfo()?;
    let app_id = app.AppUserModelId()?.to_string();
    let name = app.DisplayInfo().and_then(|info| info.DisplayName()).unwrap_or_default();
    let texts = notification.Notification()?.Visual()?.GetBinding(&KnownNotificationBindings::ToastGeneric()?)?.GetTextElements()?;
    let lines = texts.into_iter().filter_map(|text| text.Text().ok()).map(|text| text.to_string()).collect();
    let site = if is_browser(&app_id) { known_site(sites, id, site_of) } else { "" };
    let Some(said) = read_said(&format!("{app_id} {name}"), site, lines) else { return Ok(None) };
    let at = notification.CreationTime()?.UniversalTime / 10_000 - 11_644_473_600_000;
    Ok(Some(Message { id, app: said.app, sender: said.sender, text: said.text, at, app_id, from_site: said.from_site }))
}

fn read_all(sites: &mut KnownSites) -> Result<Vec<Message>> {
    let shown = UserNotificationListener::Current()?.GetNotificationsAsync(NotificationKinds::Toast)?.get()?;
    let mut messages: Vec<_> = shown.into_iter().filter_map(|notification| read_message(&notification, sites).ok().flatten()).collect();
    messages.sort_by_key(|message| (message.at, message.id));
    Ok(messages)
}

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let mut told = None;
        let mut sites = KnownSites::new();
        loop {
            std::thread::sleep(PAUSE);
            if !READING.load(Ordering::Relaxed) {
                told = None;
                continue;
            }
            let Ok(messages) = read_all(&mut sites) else { continue };
            if told.as_ref() != Some(&messages) {
                *CURRENT.lock().unwrap() = messages.clone();
                let _ = app.emit("messages", &messages);
                told = Some(messages);
            }
        }
    });
}

/// Starts or stops reading. False means the user blocked it in the Windows privacy settings.
#[tauri::command(async)]
pub fn read_messages(on: bool) -> bool {
    let granted = on
        && UserNotificationListener::Current()
            .and_then(|listener| listener.RequestAccessAsync()?.get())
            .is_ok_and(|status| status == UserNotificationListenerAccessStatus::Allowed);
    READING.store(granted, Ordering::Relaxed);
    if !granted {
        CURRENT.lock().unwrap().clear();
    }
    granted || !on
}

fn launch(target: &str) {
    unsafe {
        ShellExecuteW(None, w!("open"), &HSTRING::from(target), PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL);
    }
}

/// The browser window already on that site, or a new tab.
fn open_site(chat: &ChatApp) {
    let showing = browser_windows().into_iter().find(|(_, title)| title.to_lowercase().contains(chat.key));
    let Some((window, _)) = showing else { return launch(chat.url) };
    unsafe {
        if IsIconic(window).as_bool() {
            let _ = ShowWindow(window, SW_RESTORE);
        }
        let _ = SetForegroundWindow(window);
    }
}

/// Windows does not let another app open the exact conversation, so this opens the app it came from.
#[tauri::command(async)]
pub fn open_message(id: u32) {
    let Some(message) = CURRENT.lock().unwrap().iter().find(|m| m.id == id).cloned() else { return };
    match chat_app(message.app) {
        Some(chat) if message.from_site => open_site(chat),
        _ => launch(&format!("shell:AppsFolder\\{}", message.app_id)),
    }
}

#[tauri::command]
pub fn notification_privacy() {
    crate::shell::open_settings("privacy-notifications");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_not_written_yet_is_looked_for_again_but_not_forever() {
        let (mut sites, asked) = (KnownSites::new(), std::cell::Cell::new(0));
        let look = |found: Option<&str>| { asked.set(asked.get() + 1); found.map(str::to_string) };
        assert_eq!(known_site(&mut sites, 1, |_| look(None)), "");
        for _ in 0..3 {
            assert_eq!(known_site(&mut sites, 1, |_| look(Some("web.whatsapp.com"))), "web.whatsapp.com");
        }
        assert_eq!(asked.get(), 2);
        for _ in 0..20 {
            known_site(&mut sites, 2, |_| look(None));
        }
        assert_eq!(asked.get(), 2 + SITE_TRIES as i32);
    }

    /// Shows how Windows hands over a notification titled "Ana": `cargo test raw_notification -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn raw_notification() {
        let shown = UserNotificationListener::Current().unwrap().GetNotificationsAsync(NotificationKinds::Toast).unwrap().get().unwrap();
        println!("total={}", shown.Size().unwrap());
        for notification in shown {
            let texts = || -> Result<Vec<String>> {
                let visual = notification.Notification()?.Visual()?;
                let lines = visual.GetBinding(&KnownNotificationBindings::ToastGeneric()?)?.GetTextElements()?;
                Ok(lines.into_iter().filter_map(|line| line.Text().ok()).map(|line| line.to_string()).collect())
            };
            if texts().is_ok_and(|lines| lines.first().is_some_and(|line| line == "Ana")) {
                println!("id={:?} texts={:?}", notification.Id(), texts());
                println!("app={:?}", notification.AppInfo().and_then(|app| app.AppUserModelId()));
                println!("name={:?}", notification.AppInfo().and_then(|app| app.DisplayInfo()).and_then(|info| info.DisplayName()));
                println!("message={:?}", read_message(&notification, &mut KnownSites::new()).map(|m| m.map(|m| (m.app, m.sender, m.text))));
            }
        }
    }
}
