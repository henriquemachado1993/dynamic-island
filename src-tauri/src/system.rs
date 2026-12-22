//! One thread owns every Windows handle: it polls the system and runs the island's commands.

use crate::device_user::{user_of, DeviceUser};
use base64::Engine;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use windows::core::{w, Result};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager_,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eCapture, eConsole, eRender, EDataFlow, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ};
use windows::Win32::System::DataExchange::{GetClipboardSequenceNumber, IsClipboardFormatAvailable, RegisterClipboardFormatW};
use windows::Win32::System::Power::{
    GetSystemPowerStatus, SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED, SYSTEM_POWER_STATUS,
};
use windows::Win32::NetworkManagement::IpHelper::{FreeMibTable, GetIfTable2, MIB_IF_TABLE2};
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows::Win32::System::Threading::GetSystemTimes;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CAPITAL};

/// The system tab is on screen, the only place that shows CPU, memory and network.
pub static STATS: AtomicBool = AtomicBool::new(false);

#[derive(serde::Deserialize, Debug)]
#[serde(tag = "do", content = "v", rename_all = "snake_case")]
pub enum Cmd {
    Toggle,
    Next,
    Prev,
    Seek(f64),
    Volume(f32),
    Mute,
    MicMute,
    /// Which player the island follows. None leaves the choice to Windows.
    Player(Option<String>),
    AppVolume(String, f32),
    AppMute(String),
    /// Keeps the screen and the computer from sleeping while on.
    Awake(bool),
    /// The page (re)loaded and needs what is only sent on change.
    Hello,
}

#[derive(Clone, serde::Serialize, Default)]
struct Media { app: String, source: &'static str, title: String, artist: String, playing: bool, position: f64, duration: f64 }

#[derive(Clone, serde::Serialize)]
struct Player { id: String, name: String, playing: bool }

#[derive(Clone, serde::Serialize, Default)]
struct Snapshot {
    media: Option<Media>,
    /// Filled only when there is more than one to choose from.
    players: Vec<Player>,
    apps: Vec<crate::mixer::App>,
    volume: u32,
    muted: bool,
    output: String,
    battery: Option<u8>,
    charging: bool,
    caps: bool,
    cpu: u32,
    ram: u32,
    mic_app: Option<DeviceUser>,
    mic_muted: bool,
    cam_app: Option<DeviceUser>,
    bluetooth: Vec<crate::bluetooth::Device>,
    downloading: Vec<(String, u64)>,
    net_down: u64,
    net_up: u64,
}

fn endpoint(devices: &IMMDeviceEnumerator, flow: EDataFlow) -> Result<(IMMDevice, IAudioEndpointVolume)> {
    unsafe {
        let device = devices.GetDefaultAudioEndpoint(flow, eConsole)?;
        let volume = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)?;
        Ok((device, volume))
    }
}

fn device_name(device: &IMMDevice) -> Result<String> {
    unsafe {
        let store = device.OpenPropertyStore(STGM_READ)?;
        Ok(store.GetValue(&PKEY_Device_FriendlyName)?.to_string())
    }
}

thread_local!(static CHOSEN: std::cell::RefCell<Option<String>> = const { std::cell::RefCell::new(None) });

fn manager() -> Result<Manager_> {
    // Asking Windows for the manager is the expensive part, so it is asked once.
    thread_local!(static MANAGER: std::cell::OnceCell<Manager_> = const { std::cell::OnceCell::new() });
    MANAGER.with(|cell| {
        if cell.get().is_none() {
            let manager = Manager_::RequestAsync()?.get()?;
            let _ = cell.set(manager);
        }
        cell.get().cloned().ok_or_else(windows::core::Error::empty)
    })
}

/// The chosen player while it is open, otherwise the one Windows considers current.
fn session() -> Result<Session> {
    let manager = manager()?;
    if let Some(id) = CHOSEN.with_borrow(|c| c.clone()) {
        for s in manager.GetSessions()? {
            if s.SourceAppUserModelId()?.to_string() == id {
                return Ok(s);
            }
        }
    }
    manager.GetCurrentSession()
}

fn players() -> Result<Vec<Player>> {
    let mut found: Vec<Player> = vec![];
    for s in manager()?.GetSessions()? {
        let id = s.SourceAppUserModelId()?.to_string();
        let playing = s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).is_ok_and(|p| p == Status::Playing);
        if found.iter().all(|p| p.id != id) {
            found.push(Player { name: player_name(&id), id, playing });
        }
    }
    found.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(if found.len() > 1 { found } else { vec![] })
}

/// "Spotify.exe", "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" or "Chrome.UserData.Profile1".
fn player_name(id: &str) -> String {
    let short = id.rsplit('!').next().unwrap_or(id).rsplit('\\').next().unwrap_or(id);
    let short = if id.contains('!') && short == "App" { id.split('_').next().unwrap_or(id).rsplit('.').next().unwrap_or(id) } else { short };
    let short = if short.to_lowercase().ends_with(".exe") { short } else { short.split('.').next().unwrap_or(short) };
    crate::mixer::friendly(short)
}

fn read_media(s: &Session) -> Result<Media> {
    let props = s.TryGetMediaPropertiesAsync()?.get()?;
    let playing = s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing;
    let line = s.GetTimelineProperties()?;
    let seconds = |ticks: i64| ticks as f64 / 1e7;
    let duration = seconds(line.EndTime()?.Duration - line.StartTime()?.Duration);
    let mut position = seconds(line.Position()?.Duration);
    // Apps only publish the position now and then; advance it while playing.
    let updated = line.LastUpdatedTime()?.UniversalTime;
    if playing && updated > 0 {
        let unix = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
        let now = unix.as_nanos() as i64 / 100 + 116_444_736_000_000_000;
        position += seconds((now - updated).max(0));
    }
    Ok(Media {
        app: s.SourceAppUserModelId()?.to_string(),
        source: "",
        title: props.Title()?.to_string(),
        artist: props.Artist()?.to_string(),
        playing,
        position: position.clamp(0.0, duration.max(0.0)),
        duration,
    })
}

fn read_art(s: &Session) -> Result<String> {
    let thumb = s.TryGetMediaPropertiesAsync()?.get()?.Thumbnail()?;
    let stream = thumb.OpenReadAsync()?.get()?;
    let size = stream.Size()?.min(4_000_000) as u32;
    let reader = DataReader::CreateDataReader(&stream)?;
    reader.LoadAsync(size)?.get()?;
    let mut bytes = vec![0u8; size as usize];
    reader.ReadBytes(&mut bytes)?;
    let kind = stream.ContentType()?.to_string();
    let data = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{kind};base64,{data}"))
}

fn run(cmd: Cmd, devices: &IMMDeviceEnumerator) -> Result<()> {
    unsafe {
        match cmd {
            Cmd::Toggle => { session()?.TryTogglePlayPauseAsync()?.get()?; }
            Cmd::Next => { session()?.TrySkipNextAsync()?.get()?; }
            Cmd::Prev => { session()?.TrySkipPreviousAsync()?.get()?; }
            Cmd::Seek(s) => { session()?.TryChangePlaybackPositionAsync((s * 1e7) as i64)?.get()?; }
            Cmd::Volume(v) => {
                let (_, out) = endpoint(devices, eRender)?;
                out.SetMasterVolumeLevelScalar((v / 100.0).clamp(0.0, 1.0), std::ptr::null())?;
                out.SetMute(false, std::ptr::null())?;
            }
            Cmd::Mute => {
                let (_, out) = endpoint(devices, eRender)?;
                out.SetMute(!out.GetMute()?.as_bool(), std::ptr::null())?;
            }
            Cmd::MicMute => {
                let (_, mic) = endpoint(devices, eCapture)?;
                mic.SetMute(!mic.GetMute()?.as_bool(), std::ptr::null())?;
            }
            Cmd::Player(id) => CHOSEN.set(id),
            Cmd::AppVolume(app, level) => crate::mixer::set(devices, &app, Some(level))?,
            Cmd::AppMute(app) => crate::mixer::set(devices, &app, None)?,
            Cmd::Awake(on) => {
                // The request belongs to this thread, which lives as long as the app.
                let keep = if on { ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED } else { Default::default() };
                SetThreadExecutionState(ES_CONTINUOUS | keep);
            }
            Cmd::Hello => {}
        }
    }
    Ok(())
}

fn clipboard_is_private() -> bool {
    // Password managers flag what must not be kept in any history.
    unsafe {
        let excluded = RegisterClipboardFormatW(w!("ExcludeClipboardContentFromMonitorProcessing"));
        let viewer = RegisterClipboardFormatW(w!("Clipboard Viewer Ignore"));
        IsClipboardFormatAvailable(excluded).is_ok() || IsClipboardFormatAvailable(viewer).is_ok()
    }
}

fn is_partial(name: &str) -> bool {
    [".crdownload", ".part", ".partial", ".opdownload", ".tmp"].iter().any(|e| name.ends_with(e))
}

/// Files in the folder with size and age. On Windows the listing already carries both.
fn list(dir: &PathBuf) -> HashMap<PathBuf, (u64, Duration)> {
    let Ok(entries) = std::fs::read_dir(dir) else { return HashMap::new() };
    entries
        .flatten()
        .filter_map(|entry| {
            let meta = entry.metadata().ok()?;
            let age = meta.modified().ok()?.elapsed().unwrap_or_default();
            meta.is_file().then(|| (entry.path(), (meta.len(), age)))
        })
        .collect()
}

/// Unfinished downloads still being written, always in the same order.
fn in_progress(files: &HashMap<PathBuf, (u64, Duration)>) -> Vec<(String, u64)> {
    let mut found: Vec<_> = files
        .iter()
        .filter_map(|(path, &(size, age))| {
            let name = path.file_name()?.to_string_lossy().into_owned();
            (is_partial(&name) && !name.ends_with(".tmp") && age < Duration::from_secs(30)).then_some((name, size))
        })
        .collect();
    found.sort();
    found
}

/// Bytes received and sent so far by the physical network adapters.
fn traffic() -> (u64, u64) {
    let mut total = (0, 0);
    unsafe {
        let mut table: *mut MIB_IF_TABLE2 = std::ptr::null_mut();
        if GetIfTable2(&mut table).is_err() || table.is_null() {
            return total;
        }
        let rows = std::slice::from_raw_parts((*table).Table.as_ptr(), (*table).NumEntries as usize);
        for row in rows {
            // Bit 0 marks real hardware; filters and virtual adapters would count bytes twice.
            if row.InterfaceAndOperStatusFlags._bitfield & 1 != 0 {
                total.0 += row.InOctets;
                total.1 += row.OutOctets;
            }
        }
        FreeMibTable(table as _);
    }
    total
}

fn ticks(t: FILETIME) -> u64 {
    (t.dwHighDateTime as u64) << 32 | t.dwLowDateTime as u64
}

/// How far the song may be from where the page counts it to be, in seconds.
const POSITION_SLACK: f64 = 1.5;

/// A song moving on by itself is not a change: the page counts the seconds.
fn without_position(snap: &Snapshot) -> String {
    let mut still = snap.clone();
    if let Some(media) = still.media.as_mut() {
        media.position = 0.0;
    }
    serde_json::to_string(&still).unwrap_or_default()
}

/// `told` is the last position the page heard, and when.
fn has_jumped(told: Option<(f64, Instant)>, media: &Option<Media>) -> bool {
    let (Some((position, when)), Some(media)) = (told, media) else { return false };
    let expected = position + if media.playing { when.elapsed().as_secs_f64() } else { 0.0 };
    media.duration > 0.0 && (media.position - expected.min(media.duration)).abs() > POSITION_SLACK
}

pub fn start(app: AppHandle, commands: Receiver<Cmd>) {
    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(devices) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else { return };
        let downloads = app.path().download_dir().unwrap_or_default();
        let mut known: HashSet<PathBuf> = list(&downloads).into_keys().collect();
        let mut clip_seq = GetClipboardSequenceNumber();
        let mut art_key = String::new();
        let mut sources = crate::media_source::SourceFinder::default();
        let mut source = "";
        let mut source_reads = 0;
        let mut art = None::<String>;
        let mut art_tries = 0;
        let mut cpu_last = (0u64, 0u64);
        let mut snap = Snapshot::default();
        let mut net_last = None::<((u64, u64), Instant)>;
        let mut output = None::<(String, IAudioEndpointVolume)>;
        let mut media_at = Instant::now() - Duration::from_secs(5);
        let mut last_sent = String::new();
        let mut told = None;
        let mut slow = Instant::now() - Duration::from_secs(5);

        loop {
            match commands.recv_timeout(Duration::from_millis(200)) {
                Ok(cmd) => {
                    // What the command changes is read right away instead of on its turn.
                    let past = Instant::now() - Duration::from_secs(5);
                    if matches!(cmd, Cmd::Toggle | Cmd::Next | Cmd::Prev | Cmd::Player(_) | Cmd::Seek(_) | Cmd::Hello) {
                        media_at = past;
                    }
                    if matches!(cmd, Cmd::MicMute | Cmd::Hello) {
                        slow = past;
                    }
                    if matches!(cmd, Cmd::Hello) {
                        art_key.clear();
                        last_sent.clear();
                    }
                    if let Err(e) = run(cmd, &devices) {
                        eprintln!("command failed: {e}");
                    }
                }
                Err(RecvTimeoutError::Disconnected) => return,
                Err(RecvTimeoutError::Timeout) => {}
            }
            if let Ok((device, id)) = crate::audio::default_output(&devices) {
                if output.as_ref().map(|o| &o.0) != Some(&id) {
                    snap.output = device_name(&device).unwrap_or_default();
                    output = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok().map(|v| (id, v));
                }
            }
            if let Some((_, out)) = &output {
                snap.volume = (out.GetMasterVolumeLevelScalar().unwrap_or(0.0) * 100.0).round() as u32;
                snap.muted = out.GetMute().map(|m| m.as_bool()).unwrap_or(false);
            }
            snap.apps = if crate::mixer::SHOWN.load(Ordering::Relaxed) { crate::mixer::read(&devices) } else { vec![] };
            GetKeyState(0); // refreshes this thread's view of the keyboard
            snap.caps = GetKeyState(VK_CAPITAL.0 as i32) & 1 != 0;

            if media_at.elapsed() >= Duration::from_millis(600) {
                media_at = Instant::now();
                let current = session().ok();
                snap.players = players().unwrap_or_default();
                snap.media = current.as_ref().and_then(|s| read_media(s).ok()).filter(|m| !m.title.is_empty());
                let playing = snap.media.as_ref().is_some_and(|m| m.playing);
                crate::audio::PLAYING.store(playing, std::sync::atomic::Ordering::Relaxed);
                let key = snap.media.as_ref().map(|m| format!("{}\n{}", m.title, m.artist)).unwrap_or_default();
                if key != art_key {
                    art_key = key;
                    art = None;
                    art_tries = 0;
                    source_reads = 0;
                    let _ = app.emit("art", &art);
                }
                if let Some(media) = snap.media.as_mut() {
                    // A page renames its window a moment after the song changes.
                    if source_reads < 8 {
                        source_reads += 1;
                        source = sources.find(&media.app, &media.title, &media.artist);
                    }
                    media.source = source;
                }
                // The cover often arrives a moment after the title.
                if art.is_none() && art_tries < 12 && snap.media.is_some() {
                    art_tries += 1;
                    art = current.as_ref().and_then(|s| read_art(s).ok());
                    if art.is_some() {
                        let _ = app.emit("art", &art);
                    }
                }
            }

            let seq = GetClipboardSequenceNumber();
            if seq != clip_seq {
                clip_seq = seq;
                if !clipboard_is_private() {
                    if let Ok(mut board) = arboard::Clipboard::new() {
                        if let Ok(text) = board.get_text() {
                            if !text.trim().is_empty() && text.len() <= 20_000 {
                                let _ = app.emit("clip", text);
                            }
                        } else if let Ok(image) = board.get_image() {
                            crate::clips::add(app.clone(), image);
                        }
                    }
                }
            }

            if slow.elapsed() >= Duration::from_secs(2) {
                slow = Instant::now();
                let mut power = SYSTEM_POWER_STATUS::default();
                if GetSystemPowerStatus(&mut power).is_ok() {
                    // 128 means there is no battery, 255 unknown.
                    snap.battery = (power.BatteryFlag & 128 == 0 && power.BatteryLifePercent <= 100).then_some(power.BatteryLifePercent);
                    snap.charging = power.ACLineStatus == 1;
                }
                if STATS.load(Ordering::Relaxed) {
                    let (mut idle, mut kernel, mut user) = Default::default();
                    if GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).is_ok() {
                        let (idle, total) = (ticks(idle), ticks(kernel) + ticks(user));
                        let span = total.saturating_sub(cpu_last.1);
                        if span > 0 {
                            snap.cpu = (100 - (idle.saturating_sub(cpu_last.0) * 100 / span).min(100)) as u32;
                        }
                        cpu_last = (idle, total);
                    }
                    let mut memory = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
                    if GlobalMemoryStatusEx(&mut memory).is_ok() {
                        snap.ram = memory.dwMemoryLoad;
                    }
                    let net = traffic();
                    if let Some((before, when)) = net_last {
                        let seconds = when.elapsed().as_secs_f64().max(0.1);
                        snap.net_down = (net.0.saturating_sub(before.0) as f64 / seconds) as u64;
                        snap.net_up = (net.1.saturating_sub(before.1) as f64 / seconds) as u64;
                    }
                    net_last = Some((net, Instant::now()));
                } else {
                    net_last = None;
                }
                snap.mic_app = user_of("microphone");
                snap.cam_app = user_of("webcam");
                snap.bluetooth = crate::bluetooth::read();
                snap.mic_muted = endpoint(&devices, eCapture).and_then(|(_, m)| m.GetMute()).map(|m| m.as_bool()).unwrap_or(false);

                let now = list(&downloads);
                snap.downloading = in_progress(&now);
                // Empty files are browser placeholders: they only count once something is in them.
                let filled: HashSet<PathBuf> = now.into_iter().filter(|(_, (size, _))| *size > 0).map(|(path, _)| path).collect();
                for path in &filled {
                    let name = path.file_name().unwrap_or_default().to_string_lossy();
                    let ours = crate::files::OWN.lock().unwrap().contains(path);
                    if !ours && !known.contains(path) && !is_partial(&name) && !name.starts_with('.') {
                        let _ = app.emit("downloaded", path.to_string_lossy());
                    }
                }
                known = filled;
            }
            // The page redraws on every message, so it only hears about changes.
            let json = without_position(&snap);
            if json != last_sent || has_jumped(told, &snap.media) {
                last_sent = json;
                told = snap.media.as_ref().map(|media| (media.position, Instant::now()));
                let _ = app.emit("state", &snap);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn players_get_readable_names() {
        for (id, name) in [
            ("Spotify.exe", "Spotify"),
            ("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "Spotify"),
            ("Microsoft.ZuneMusic_8wekyb3d8bbwe!App", "ZuneMusic"),
            ("Chrome.UserData.Profile1", "Chrome"),
            ("MSEdge", "Edge"),
            ("308046B0AF4A39CB", "Firefox"),
        ] {
            assert_eq!(player_name(id), name);
        }
    }

    #[test]
    fn a_song_moving_on_is_not_told_but_a_jump_is() {
        let at = |position, playing| Some(Media { title: "Song".into(), position, playing, duration: 200.0, ..Default::default() });
        let snap = |position| Snapshot { media: at(position, true), ..Default::default() };
        assert_eq!(without_position(&snap(10.0)), without_position(&snap(11.0)));
        let ten_seconds_ago = Instant::now() - Duration::from_secs(10);
        assert!(!has_jumped(Some((30.0, ten_seconds_ago)), &at(40.2, true)));
        assert!(has_jumped(Some((30.0, ten_seconds_ago)), &at(90.0, true)));
        assert!(!has_jumped(Some((30.0, ten_seconds_ago)), &at(30.0, false)));
        assert!(!has_jumped(Some((195.0, ten_seconds_ago)), &at(200.0, true)));
        assert!(!has_jumped(None, &at(5.0, true)));
    }

    #[test]
    fn every_live_download_is_listed_in_order() {
        let file = |name: &str, size, age| (PathBuf::from(name), (size, Duration::from_secs(age)));
        let files = HashMap::from([
            file("b.zip.crdownload", 20, 1),
            file("a.iso.part", 10, 1),
            file("stalled.crdownload", 5, 60),
            file("scratch.tmp", 5, 1),
            file("done.pdf", 5, 1),
        ]);
        assert_eq!(in_progress(&files), [("a.iso.part".to_string(), 10), ("b.zip.crdownload".to_string(), 20)]);
    }
}
