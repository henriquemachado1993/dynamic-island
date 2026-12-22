//! Where the music or video comes from. Players name themselves; a browser only says "Chrome",
//! so the site is recognized by the browser's windows, tabs and address.

use crate::browser_tabs::{BrowserWindow, TabReader};
use std::collections::HashMap;
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetClassNameW, GetWindowTextW};

/// Longer names first: "YouTube Music" also contains "YouTube".
const SITES: [(&str, &str); 12] = [
    ("youtube music", "ytmusic"),
    ("youtube", "youtube"),
    ("deezer", "deezer"),
    ("spotify", "spotify"),
    ("soundcloud", "soundcloud"),
    ("apple music", "applemusic"),
    ("amazon music", "amazonmusic"),
    ("prime video", "primevideo"),
    ("netflix", "netflix"),
    ("twitch", "twitch"),
    ("tidal", "tidal"),
    ("vimeo", "vimeo"),
];
const HOSTS: [(&str, &str); 13] = [
    ("music.youtube.com", "ytmusic"),
    ("youtube.com", "youtube"),
    ("deezer.com", "deezer"),
    ("spotify.com", "spotify"),
    ("soundcloud.com", "soundcloud"),
    ("music.apple.com", "applemusic"),
    ("music.amazon.com", "amazonmusic"),
    ("music.amazon.com.br", "amazonmusic"),
    ("primevideo.com", "primevideo"),
    ("netflix.com", "netflix"),
    ("twitch.tv", "twitch"),
    ("tidal.com", "tidal"),
    ("vimeo.com", "vimeo"),
];
/// How browsers mark, in the tab's name, that it is making sound.
const AUDIBLE: [&str; 5] = ["audio playing", "playing audio", "reproduzindo áudio", "áudio em reprodução", "reprodução de áudio"];
const APPS: [(&str, &str); 9] = [
    ("spotify", "spotify"),
    ("deezer", "deezer"),
    ("tidal", "tidal"),
    ("applemusic", "applemusic"),
    ("amazonmusic", "amazonmusic"),
    ("vlc", "vlc"),
    ("cinhimbnkkaeohfgghhklpknlkffjgod", "ytmusic"),
    ("agimnkijcaahngcdmfeangaknmldooml", "youtube"),
    ("pjibgclleladliembfgfagdaldikeohf", "spotify"),
];
const BROWSERS: [(&str, &str); 6] =
    [("chrome", "chrome"), ("msedge", "edge"), ("308046b0af4a39cb", "firefox"), ("firefox", "firefox"), ("brave", "brave"), ("opera", "opera")];

fn lookup(table: &[(&str, &'static str)], text: &str) -> Option<&'static str> {
    let text = text.to_lowercase();
    table.iter().find(|(word, _)| text.contains(word)).map(|(_, source)| *source)
}

pub fn is_browser(app: &str) -> bool {
    lookup(&BROWSERS, app).is_some()
}

/// The site named after the song in a window title such as "(3) Song - YouTube - Google Chrome".
fn site_showing(song: &str, window_title: &str) -> Option<&'static str> {
    let at = window_title.find(song)?;
    let around = format!("{} {}", &window_title[..at], &window_title[at + song.len()..]);
    // The Spotify site shows only "Song • Artist".
    lookup(&SITES, &around).or_else(|| around.contains(" • ").then_some("spotify"))
}

fn site_at(address: &str) -> Option<&'static str> {
    let address = address.split_once("://").map_or(address, |(_, rest)| rest).to_lowercase();
    let host = address.split(['/', '?', ':']).next()?;
    HOSTS.iter().find(|(site, _)| host == *site || host.ends_with(&format!(".{site}"))).map(|(_, source)| *source)
}

/// From the surest sign to the weakest: the address of the window with the song, a tab with the song,
/// a tab making sound, and at last the only music site open.
fn site_open(song: &str, windows: &[BrowserWindow]) -> Option<&'static str> {
    let tabs = || windows.iter().flat_map(|window| &window.tabs);
    let audible = |tab: &&String| AUDIBLE.iter().any(|mark| tab.to_lowercase().contains(mark));
    let by_address = windows.iter().filter(|window| window.title.contains(song)).find_map(|window| site_at(&window.address));
    by_address.or_else(|| tabs().find_map(|tab| site_showing(song, tab))).or_else(|| tabs().filter(audible).find_map(|tab| lookup(&SITES, tab))).or_else(|| {
        let mut open: Vec<_> = tabs().filter_map(|tab| lookup(&SITES, tab)).collect();
        open.sort();
        open.dedup();
        if let [only] = open[..] { Some(only) } else { None }
    })
}

pub fn browser_windows() -> Vec<(HWND, String)> {
    unsafe extern "system" fn collect(window: HWND, found: LPARAM) -> BOOL {
        unsafe {
            let mut text = [0u16; 512];
            let len = GetClassNameW(window, &mut text) as usize;
            let class = String::from_utf16_lossy(&text[..len]);
            if class.starts_with("Chrome_WidgetWin") || class == "MozillaWindowClass" {
                let len = GetWindowTextW(window, &mut text) as usize;
                if len > 0 {
                    (*(found.0 as *mut Vec<(HWND, String)>)).push((window, String::from_utf16_lossy(&text[..len])));
                }
            }
            BOOL(1)
        }
    }
    let mut windows: Vec<(HWND, String)> = Vec::new();
    let _ = unsafe { EnumWindows(Some(collect), LPARAM(&mut windows as *mut _ as isize)) };
    windows
}

/// Remembers the last site of each browser: the next song usually plays in the same tab, even in the background.
#[derive(Default)]
pub struct SourceFinder {
    tab_reader: Option<TabReader>,
    last_site: HashMap<String, &'static str>,
}

impl SourceFinder {
    pub fn find(&mut self, app: &str, song: &str, artist: &str) -> &'static str {
        if let Some(source) = lookup(&APPS, app) {
            return source;
        }
        let Some(browser) = lookup(&BROWSERS, app) else { return "" };
        let windows = browser_windows();
        let titles: Vec<String> = windows.iter().map(|(_, title)| title.clone()).collect();
        if titles.iter().all(|title| site_showing(song, title).is_none()) {
            if let Some(site) = self.site_in_tabs(song, windows) {
                self.last_site.insert(app.to_string(), site);
                return site;
            }
        }
        self.site_among(app, song, artist, &titles).unwrap_or(browser)
    }

    fn site_in_tabs(&mut self, song: &str, windows: Vec<(HWND, String)>) -> Option<&'static str> {
        if self.tab_reader.is_none() {
            self.tab_reader = TabReader::new().ok();
        }
        let reader = self.tab_reader.as_ref()?;
        let windows: Vec<_> = windows.into_iter().map(|(handle, title)| reader.read(handle, title)).collect();
        site_open(song, &windows)
    }

    fn site_among(&mut self, app: &str, song: &str, artist: &str, titles: &[String]) -> Option<&'static str> {
        let youtube_channel = artist.ends_with("VEVO") || artist.ends_with(" - Topic");
        let seen = titles.iter().find_map(|title| site_showing(song, title)).or(youtube_channel.then_some("youtube"));
        if let Some(site) = seen {
            self.last_site.insert(app.to_string(), site);
        }
        seen.or_else(|| self.last_site.get(app).copied())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn site_comes_from_the_window_playing_the_song() {
        assert_eq!(site_showing("Rain", "(3) Rain - YouTube - Google Chrome"), Some("youtube"));
        assert_eq!(site_showing("Rain", "Rain - Haru | YouTube Music"), Some("ytmusic"));
        assert_eq!(site_showing("Rain", "Rain - Haru - Deezer - Google Chrome"), Some("deezer"));
        assert_eq!(site_showing("Rain", "Rain • Haru - Google Chrome"), Some("spotify"));
        assert_eq!(site_showing("Rain", "News - YouTube"), None);
        assert_eq!(site_showing("Deezer sessions", "Deezer sessions - Google Chrome"), None);
    }

    fn window(title: &str, address: &str, tabs: &[&str]) -> BrowserWindow {
        BrowserWindow { title: title.into(), address: address.into(), tabs: tabs.iter().map(|tab| tab.to_string()).collect() }
    }

    #[test]
    fn a_site_playing_in_a_background_tab_is_recognized() {
        let mail = |tabs| [window("Inbox - Google Chrome", "mail.google.com/mail", tabs)];
        assert_eq!(site_open("Rain", &mail(&["Inbox", "Rain - Haru - Deezer"])), Some("deezer"));
        assert_eq!(site_open("Rain", &mail(&["Trailer - YouTube", "Home - Deezer - Reproduzindo áudio"])), Some("deezer"));
        assert_eq!(site_open("Rain", &mail(&["Inbox", "Deezer"])), Some("deezer"));
        assert_eq!(site_open("Rain", &mail(&["Trailer - YouTube", "Deezer"])), None);
        assert_eq!(site_open("Rain", &mail(&["Inbox"])), None);
    }

    #[test]
    fn the_address_tells_when_the_title_does_not() {
        assert_eq!(site_open("Rain", &[window("Rain - Haru - Google Chrome", "deezer.com/br/album/1", &["Rain - Haru"])]), Some("deezer"));
        assert_eq!(site_at("https://www.youtube.com/watch?v=1"), Some("youtube"));
        assert_eq!(site_at("music.youtube.com/watch"), Some("ytmusic"));
        assert_eq!(site_at("notdeezer.com"), None);
        assert_eq!(site_at("example.com/deezer.com"), None);
    }

    #[test]
    fn next_song_in_a_background_tab_keeps_the_site() {
        let mut finder = SourceFinder::default();
        let showing = ["One - Deezer - Google Chrome".to_string()];
        assert_eq!(finder.site_among("Chrome", "One", "", &showing), Some("deezer"));
        assert_eq!(finder.site_among("Chrome", "Two", "", &["Mail - Google Chrome".to_string()]), Some("deezer"));
        assert_eq!(finder.site_among("MSEdge", "Two", "", &[]), None);
    }

    /// What is found right now for a song: `ILHA_SONG="..." cargo test site_now -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn site_now() {
        let _ = unsafe { windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_MULTITHREADED) };
        let song = std::env::var("ILHA_SONG").expect("ILHA_SONG");
        let start = std::time::Instant::now();
        println!("site={} took={:?}", SourceFinder::default().find("Chrome", &song, ""), start.elapsed());
    }

    #[test]
    fn installed_players_name_themselves() {
        let mut finder = SourceFinder::default();
        assert_eq!(finder.find("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "x", ""), "spotify");
        assert_eq!(finder.find("Foo.exe", "x", ""), "");
    }
}
