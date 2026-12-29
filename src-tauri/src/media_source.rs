//! Where the music or video comes from. Players name themselves; a browser only says "Chrome",
//! so the site is recognized by the browser's windows, tabs and address.

use crate::browser_tabs::{BrowserWindow, TabReader};
use crate::media_sites::{episode_in, has_episodes_in_tab, lookup, site_at, site_named};
use std::collections::HashMap;
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetClassNameW, GetWindowTextW, GetWindowThreadProcessId};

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

pub fn is_browser(app: &str) -> bool {
    lookup(&BROWSERS, app).is_some()
}

/// The site named after the song in a window title such as "(3) Song - YouTube - Google Chrome".
fn site_showing(song: &str, window_title: &str) -> Option<&'static str> {
    let at = window_title.find(song)?;
    let around = format!("{} {}", &window_title[..at], &window_title[at + song.len()..]);
    // The Spotify site shows only "Song • Artist".
    site_named(&around).or_else(|| around.contains(" • ").then_some("spotify"))
}

#[derive(Debug, PartialEq)]
enum Open {
    Site(&'static str),
    /// Several make sound, and nothing says which one this is.
    Unsure,
    Unknown,
}

/// From the surest sign to the weakest: the address of the window with the song, a tab with the song, the tabs making
/// sound, and at last the only known site open.
fn site_open(song: &str, artist: &str, windows: &[BrowserWindow]) -> Open {
    let tabs = || windows.iter().flat_map(|window| &window.tabs);
    let by_address = windows.iter().filter(|window| window.title.contains(song)).find_map(|window| site_at(&window.address));
    if let Some(site) = by_address.or_else(|| tabs().find_map(|tab| site_showing(song, &tab.name))) { return Open::Site(site) }
    let distinct = |mut sites: Vec<&'static str>| { sites.sort(); sites.dedup(); sites };
    let audible = distinct(tabs().filter(|tab| tab.is_audible).filter_map(|tab| site_named(&tab.name)).collect());
    if let [only] = audible[..] { return Open::Site(only) }
    if !audible.is_empty() {
        // A live has the channel in its tab, and Prime Video says its own name in the title.
        let by_artist = || tabs().filter(|tab| tab.is_audible && !artist.is_empty() && tab.name.contains(artist)).find_map(|tab| site_named(&tab.name));
        return site_named(song).filter(|site| audible.contains(site)).or_else(by_artist).map_or(Open::Unsure, Open::Site);
    }
    match distinct(tabs().filter_map(|tab| site_named(&tab.name)).collect())[..] { [only] => Open::Site(only), _ => Open::Unknown }
}

/// The episode, from the tab that is playing or, without a sign of sound, from any of that site.
fn episode_open(site: &str, title: &str, windows: &[BrowserWindow]) -> Option<String> {
    if !has_episodes_in_tab(site) { return None }
    let mut tabs: Vec<_> = windows.iter().flat_map(|window| &window.tabs).collect();
    tabs.sort_by_key(|tab| !tab.is_audible);
    tabs.into_iter().find_map(|tab| episode_in(&tab.name, title))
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

/// What is open in another browser says nothing of what this one plays. A program that cannot be asked for its name stays.
fn belongs_to(browser: &str, program: Option<&str>) -> bool { program.is_none_or(|program| lookup(&BROWSERS, program) == Some(browser)) }
fn program_of(window: HWND) -> Option<String> {
    let mut id = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut id)) };
    crate::games::file_of_process(id)?.rsplit('\\').next().map(String::from)
}

/// Where it plays, and which episode when only the page says it.
#[derive(Default, Debug, PartialEq, Clone)]
pub struct Found { pub site: &'static str, pub episode: Option<String> }
fn only(site: &'static str) -> Found { Found { site, episode: None } }

/// Remembers the last site of each browser: the next song usually plays in the same tab, even in the background.
#[derive(Default)]
pub struct SourceFinder {
    tab_reader: Option<TabReader>,
    last_site: HashMap<String, &'static str>,
}

impl SourceFinder {
    pub fn find(&mut self, app: &str, song: &str, artist: &str) -> Found {
        if let Some(source) = lookup(&APPS, app) {
            return only(source);
        }
        let Some(browser) = lookup(&BROWSERS, app) else { return only("") };
        let windows: Vec<_> = browser_windows().into_iter().filter(|(window, _)| belongs_to(browser, program_of(*window).as_deref())).collect();
        let titles: Vec<String> = windows.iter().map(|(_, title)| title.clone()).collect();
        if titles.iter().all(|title| site_showing(song, title).is_none()) {
            let windows = self.read_tabs(windows);
            match site_open(song, artist, &windows) {
                Open::Site(site) => {
                    self.last_site.insert(app.to_string(), site);
                    return Found { site, episode: episode_open(site, song, &windows) };
                }
                Open::Unsure => { self.last_site.remove(app); }
                Open::Unknown => {}
            }
        }
        only(self.site_among(app, song, artist, &titles).unwrap_or(browser))
    }

    fn read_tabs(&mut self, windows: Vec<(HWND, String)>) -> Vec<BrowserWindow> {
        if self.tab_reader.is_none() {
            self.tab_reader = TabReader::new().ok();
        }
        let Some(reader) = self.tab_reader.as_ref() else { return vec![] };
        windows.into_iter().map(|(handle, title)| reader.read(handle, title)).collect()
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
    use crate::browser_tabs::Tab;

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
        BrowserWindow { title: title.into(), address: address.into(), tabs: tabs.iter().map(|tab| Tab::named(tab)).collect() }
    }

    #[test]
    fn a_site_playing_in_a_background_tab_is_recognized() {
        let open = |tabs| site_open("Rain", "", &[window("Inbox - Google Chrome", "mail.google.com/mail", tabs)]);
        assert_eq!(open(&["Inbox", "Rain - Haru - Deezer"]), Open::Site("deezer"));
        assert_eq!(open(&["Trailer - YouTube", "Home - Deezer - Reproduzindo áudio"]), Open::Site("deezer"));
        assert_eq!(open(&["Inbox", "Deezer"]), Open::Site("deezer"));
        assert_eq!(open(&["Trailer - YouTube", "Deezer"]), Open::Unknown);
        assert_eq!(open(&["Inbox"]), Open::Unknown);
    }

    /// As Chrome had them on 2026-12-29, with the three playing at once.
    #[test]
    fn with_several_sites_making_sound_none_gets_the_logo_of_another() {
        let tabs = ["\u{2068}Red Tide\u{2069} • HBO\u{a0}Max - Audio playing", "Prime Video: The X-Files - Season 1 - Audio playing", "caspervandien - Twitch - Audio playing"];
        let windows = [window("caspervandien - Twitch - Google Chrome", "twitch.tv/caspervandien", &tabs)];
        assert_eq!(site_open("Front Page Today!", "caspervandien", &windows), Open::Site("twitch"));
        assert_eq!(site_open("Prime Video: The X-Files - Season 1", "", &windows), Open::Site("primevideo"));
        assert_eq!(site_open("The Mentalist", "", &windows), Open::Unsure);
        let alone = [window("Inbox", "mail.google.com", &[tabs[0], "Prime Video: The X-Files - Season 1", "caspervandien - Twitch"])];
        assert_eq!(site_open("The Mentalist", "", &alone), Open::Site("hbomax"));
        assert_eq!(episode_open("hbomax", "The Mentalist", &alone).as_deref(), Some("Red Tide"));
        assert_eq!(episode_open("twitch", "The Mentalist", &alone), None);
    }

    #[test]
    fn only_the_windows_of_the_browser_that_plays_count() {
        for (browser, program, is_its) in [("firefox", Some("firefox.exe"), true), ("firefox", Some("chrome.exe"), false), ("chrome", Some("msedge.exe"), false), ("edge", Some("msedge.exe"), true), ("chrome", Some("Discord.exe"), false), ("opera", None, true)] {
            assert_eq!(belongs_to(browser, program), is_its, "{browser} {program:?}");
        }
    }

    #[test]
    fn a_film_of_hbo_max_is_not_taken_for_spotify() {
        assert_eq!(site_showing("Dune", "\u{2068}Dune\u{2069} • HBO\u{a0}Max — Mozilla Firefox"), Some("hbomax"));
    }

    #[test]
    fn the_address_tells_when_the_title_does_not() {
        assert_eq!(site_open("Rain", "", &[window("Rain - Haru - Google Chrome", "deezer.com/br/album/1", &["Rain - Haru"])]), Open::Site("deezer"));
    }

    #[test]
    fn next_song_in_a_background_tab_keeps_the_site() {
        let mut finder = SourceFinder::default();
        let showing = ["One - Deezer - Google Chrome".to_string()];
        assert_eq!(finder.site_among("Chrome", "One", "", &showing), Some("deezer"));
        assert_eq!(finder.site_among("Chrome", "Two", "", &["Mail - Google Chrome".to_string()]), Some("deezer"));
        assert_eq!(finder.site_among("MSEdge", "Two", "", &[]), None);
    }

    /// What is found right now for a song: `ILHA_SONG="..." ILHA_APP=Firefox cargo test site_now -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn site_now() {
        let _ = unsafe { windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_MULTITHREADED) };
        let song = std::env::var("ILHA_SONG").expect("ILHA_SONG");
        let app = std::env::var("ILHA_APP").unwrap_or("Chrome".into());
        let mut finder = SourceFinder::default();
        for (window, title) in browser_windows() {
            let program = program_of(window);
            if lookup(&BROWSERS, &app).is_some_and(|browser| belongs_to(browser, program.as_deref())) {
                let read = finder.read_tabs(vec![(window, title)]);
                println!("{program:?} at {:?}: {} tabs, sites {:?}", site_at(&read[0].address), read[0].tabs.len(), read[0].tabs.iter().filter_map(|tab| Some((site_named(&tab.name)?, tab.is_audible))).collect::<Vec<_>>());
            }
        }
        let start = std::time::Instant::now();
        println!("site={:?} took={:?}", finder.find(&app, &song, ""), start.elapsed());
    }

    #[test]
    fn installed_players_name_themselves() {
        let mut finder = SourceFinder::default();
        assert_eq!(finder.find("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "x", ""), only("spotify"));
        assert_eq!(finder.find("Foo.exe", "x", ""), only(""));
    }
}
