# Ilha

A Dynamic Island for Windows, built with [Tauri](https://tauri.app). It floats above your other windows, shows what is happening on the computer and grows when you click it. Clicks outside the island go through to whatever is behind it.

The interface is in Brazilian Portuguese.

## Features

**Live activities**
- **Music:** cover, controls, player picker, per-app volume and an equalizer driven by the audio that is playing. Synced lyrics are optional.
- **Timers:** several at once, with a name and any duration (for example `45 min bolo`), pomodoro cycles of 4 rounds (25 + 5 or 50 + 10) and a stopwatch.
- **Privacy indicators:** which app is using the microphone or the camera, with a button to mute the microphone.
- **Notices:** volume, audio output, Caps Lock, charger, low battery (20% and 10%), finished downloads, rain on the way and Bluetooth devices connecting, with their battery when they report it to Windows.

**The hub** (open the island)
- **Now:** clock, calendar, current activities and quick actions (screenshot, lock, keep awake, microphone, calculator).
- **Weather:** current conditions, the next hours and 5 days.
- **Notes** and **clipboard history:** up to 50 entries, images included, with search and pinning.
- **Shelf:** up to 20 files, with thumbnails, selection, zip, the Windows share panel and drag out to other apps.
- **System:** CPU, memory, network, disk and connected Bluetooth devices.
- **Claude Code:** plan usage limits.
- **Settings:** position, monitor, size, accent colour, keyboard shortcut, which notices appear, quiet hours, tab order and start with Windows.

The island hides while a full screen app is running.

## Gestures

| When the island is | Do this | To |
|---|---|---|
| Closed | Click | Open the current activity |
| Closed | Swipe sideways | Change or dismiss the activity |
| Closed | Pull away from the screen edge | Open it |
| Closed | Press and hold | Go to the hub |
| Closed | Scroll | Change the volume |
| Open | Push back towards the edge | Close it |
| Open | Two-finger swipe sideways | Change tabs |

## Keyboard

`Alt + Win + I` opens and closes the island from any app. Change it or turn it off in the settings.

| Key | Does |
|---|---|
| Arrows | Move between controls and tabs |
| Enter or Space | Press |
| 1 to 9 | Go straight to a tab |
| Backspace | Go back |
| Esc | Close and return to the app you were in |

To quit, use the tray icon and choose **Sair da Ilha**.

## Requirements

- Windows 10 or 11 (developed and tested on Windows 11)
- [Node.js](https://nodejs.org)
- [Rust](https://rustup.rs) with the MSVC toolchain and the Visual Studio C++ build tools
- WebView2 runtime (included in Windows 11)

## Build and run

```powershell
npm install
```

```powershell
npm run dev
```

To build the executable at `src-tauri\target\release\ilha.exe`:

```powershell
npm run tauri build -- --no-bundle
```

To build the NSIS installer:

```powershell
npm run build
```

Run the tests from `src-tauri` with `cargo test`.

## Claude Code usage limits

The island runs `claude -p "/usage"` every 15 minutes, and when you open the tab. It never reads or stores a token. Install the CLI and sign in once:

```powershell
irm https://claude.ai/install.ps1 | iex
```

```powershell
claude auth login
```

The output of `/usage` is not a documented format. The parser (`src-tauri/src/claude.rs`) reads the lines containing `% used`, so it may break when the CLI changes.

## Privacy

These are the only cases where something leaves your computer:

| Feature | Service | What is sent |
|---|---|---|
| Weather | [Open-Meteo](https://open-meteo.com) | The city you type and its coordinates |
| Lyrics | [LRCLIB](https://lrclib.net) | Song title and artist |
| Claude limits | Your own Claude Code CLI | Whatever the CLI sends; only if it is installed |

- The equalizer computes loudness levels from the system audio. Nothing is recorded.
- Clipboard history lives in memory and is gone when you quit. Only pinned items are saved.
- Content that password managers mark as private is not kept.
- Notes, settings, timers and the shelf are stored on this computer.

## Limitations

Messages and meetings from other apps, screen brightness and screen recording are not supported. The battery of each AirPod and of the case is not read separately.

## Project layout

| Path | Contents |
|---|---|
| `src/` | The interface: plain HTML, CSS and JavaScript, no bundler |
| `src-tauri/src/` | Rust: window behaviour and Windows integration (media, audio, clipboard, files, system) |
| `mockup/` | The interactive HTML mockup the design started from |
