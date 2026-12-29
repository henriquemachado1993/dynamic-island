# Dynamic Island

A dynamic island for Windows, built with [Tauri](https://tauri.app). It floats above your other windows, shows what is happening on the computer and grows when you click it. Clicks outside the island go through to whatever is behind it.

**[⬇ Download for Windows](https://github.com/henriquemachado1993/dynamic-island/releases/latest)** (Windows 10 or 11)

![The closed island with the weather, music, a timer, a pull request and an agent; below, the player and the Now tab](docs/images/overview.png)

The interface is in English and Brazilian Portuguese. It follows the Windows language until you choose one in the settings.

The first time it opens, a short introduction helps you set it up: how you will use it, how it looks, what to turn on, and Rick. **Everyday** keeps to the essentials and only offers Rick at the end. **With an assistant** sets him up right there: pick an AI, install it, sign in and test it, or use only the quick requests. **For coding** adds GitHub and the AI agents, which can be installed there too. Rick and the coding tools are turned on apart from each other, in **Settings, Tabs**. Starting with Windows comes turned on there, and counts only when you press Continue. You can skip it, change everything later in the settings, and see it again in **Settings, General**.

## Features

**Live activities**
- **Music:** cover, controls, player picker, one button for where the sound comes out and the volume of each app, and an equalizer driven by the audio that is playing. Synced lyrics are optional. A badge on the cover shows the app or site it comes from (YouTube, Deezer, Spotify and others).
- **Video:** series, films and lives on Netflix, Prime Video, HBO Max, Disney+, Globoplay, Apple TV, Paramount+, Crunchyroll, Twitch and Vimeo, in Chrome, Edge, Brave, Opera or Firefox. Buttons go 10 seconds back and forward and the player says when it ends, where the service allows it; on HBO Max, the episode too.
- **Timers:** several at once, with a name and any duration (for example `45 min bolo`), pomodoro cycles of 4 rounds (25 + 5 or 50 + 10) and a stopwatch.
- **Privacy indicators:** which app is using the microphone or the camera, with a button to mute the microphone.
- **Notices:** volume, audio output, Caps Lock, charger, low battery (20% and 10%), finished downloads, rain on the way and devices coming and going: USB sticks, disks, controllers, headsets, cameras, keyboards, phones, screens and Bluetooth, with their battery when they report it. A stick can be opened or ejected right there, and a controller running low says so. Trouble is told before it hurts: a drive almost full, the internet gone and back, and Windows waiting to restart.

**The hub** (open the island)
- **Now:** what is happening comes first, by urgency, each with its own button: finish or put off a reminder, see an agent's request, pause a timer or the music. Then the next reminder of the day, a line that answers while you type, such as `15% of 340`, `200 + 10%`, `20 eur in usd` or `5 km in miles` (Enter copies), and does what you ask, such as `timer 10 min tea`, `remind me to pay the bill tomorrow 10am`, `note idea for the site`, `volume 30` or `next song`, with an undo. It understands these by itself, without any AI. With **[Rick](#rick-the-assistant)** on, his ball of light takes the place of that line, and what you type goes to his. Then quick actions (screenshot, lock, keep awake, mute the microphone), with Wi-Fi (and the network in use), Bluetooth and screen brightness when the computer has them. Each screen has its own brightness, and external monitors take part, on a desktop too, if they accept orders by cable (DDC/CI).
- **Weather:** where you are, from the Windows location, or in up to 20 places you choose: current conditions, the next hours, 10 days, air quality, UV, wind, sun and moon, over a sky that follows the hour and the weather. **See all** opens the whole forecast, where cities are added and a star picks the main one, which the closed island shows.
- **Messages:** WhatsApp, Teams, Slack, Discord, Telegram, Signal, Messenger, Instagram and Google Chat, from the installed app or the site in a browser. The notice can show everything, only the name or nothing, and a button opens the app.
- **Calendar:** click the date on the first tab. The month is on one side, with a dot for each thing to do, and the chosen day on the other. Write `dentist 3pm to 4pm` or `dentista 15h às 16h` on it, or fill in the form: an event can have an end, repeat, and call from 10 minutes to a day before. Events are reminders, so they are also in that tab and call in the same way.
- **Reminders:** write them as you would say them, such as `pay the gym tomorrow 10am !!` or `pagar academia amanhã 10h !!`, or pick the day, time and repetition. One marked **attention** stays on the closed island, in amber, until you finish it or put it off. An **urgent** one turns the island red, rings an alarm even in quiet hours, and returns every 5 minutes. Put off for 5 minutes, an hour, until tomorrow or for as long as you type.
- **Notes:** as many as you want, with search and pinning, written in Markdown. Buttons and shortcuts (Ctrl+B, Ctrl+I, Ctrl+E, Ctrl+K) do the formatting, lists go on by themselves, and tasks can be ticked while reading.
- **Clipboard history:** up to 50 entries, images included, with search and pinning.
- **Shelf:** up to 20 files, with thumbnails, selection, zip, the Windows share panel and drag out to other apps.
- **Screen capture:** pictures and videos of an area, a window or the whole screen. The island becomes the bar of controls while you choose, and the clock while it records, with pause, microphone and stop. It stays out of what is captured. Videos are MP4 with the computer's sound, and the microphone only if you turn it on. Afterwards you can copy, drag it to a chat, cut a video or turn it into a GIF (up to a minute), draw on a picture or copy the text in it. A recording interrupted by a power cut is recovered the next time the island opens.
- **System:** short pages (summary, internet, devices, ports and the island itself), opening with what needs attention. The page of the island shows how much memory, processor and disk it takes, with everything opened for Rick, and measures only while it is open. They show the volume and where the sound comes out, CPU, memory, graphics card (use, memory and temperature), every drive with its free space, network traffic, connected devices and, if you want, the answer time and a speed test of your internet. Who writes code also sees the ports in use by their own programs, such as `localhost:3000`, to open or end them.
- **AI agents:** follow Claude Code, Codex, Copilot CLI and, still experimental, Grok Build and Google Antigravity at a glance: how each conversation is going and for how long, the step under way, the plan, the changed files, the branch with its commits not sent yet, its pull request when GitHub is on, and what is left of each limit of their plans. Know when they end, with the start of what they answered, and answer Claude Code's permission requests. One click opens the whole conversation, with its formatting, the output of each step and the differences in each file.
- **GitHub:** your open pull requests with their checks, the ones waiting for your review and your unread notifications. Get a notice when someone asks for your review, mentions you or when CI fails, and run failed GitHub Actions again. Checks in progress show on the closed island.
- **Games and full screen:** what arrives while an app covers the screen is kept and told together afterwards, with how long you played. A reminder to take a break is optional. Nothing is read from the games. The Windows power plan is picked in **Settings, Games and power**, where Ultimate Performance can be unlocked when Windows hides it, and removed. It can also follow you, once you turn that on: Ultimate Performance (or High performance) while playing, Power saver when nobody uses the computer, and Balanced otherwise.
- **Settings:** eight short categories (Rick, appearance, notices, tabs, games and power, screen capture, shortcuts, general). They hold pill or notch, six positions, monitor, size, smoothness of the continuous animations (the monitor's own rate by default, down to 30 Hz to save power), theme (light, dark, six more or your own background, or following the light and dark modes of Windows), colour (the one of the theme, the one of Windows, four ready ones or any other), which notices appear, quiet hours, start with Windows, updates and which tabs appear, in which order. A hidden tab also stops looking for news and showing notices.
- **Checkup** (in the settings): what each part in use needs, such as Windows permissions, Claude Code or the GitHub CLI, with a button to get what is missing. An install shows how much has been downloaded, can be cancelled until it is all here, and is still there if the island is closed and opened again.

![An urgent reminder on the island, the list of reminders and a note](docs/images/reminders.png)

![A USB stick just connected, and four pages of the system tab: the summary with what needs attention, the internet, the devices and what the island itself takes](docs/images/system.png)

![A rain notice above the weather tab, over the sky of a morning in Lisbon, and the whole forecast of Tokyo at dusk beside the list of cities](docs/images/weather.png)

![The first step of the introduction, the categories of the settings and the appearance page](docs/images/settings.png)

The island hides while a full screen app is running. An urgent reminder still rings.

## Rick, the assistant

![Rick's ball beside the closed island, listening, thinking, telling what he did with an undo, answering on this computer how much the island takes, and asking before deleting three files](docs/images/rick.png)

Click his ball of light, say what you want, and he does it, on the island or on the computer. He uses an AI you already have, and is off until you turn him on.

### Setting him up

1. Open the island, go to **Settings, Rick** and turn on **Use Rick**.
2. In **AI**, turn one on. What is missing has a button there: **Install**, through Microsoft's winget, **Sign in** or **Prepare**. Press **Test** to see it answer.
3. To talk to him, press **Download** in **Microphone** (434 MB, once). It works without a graphics card. It is optional: without it, you type.
4. In **Start**, give him a shortcut. `Alt + Win + A` is suggested, and it works even with a game in full screen, with sounds in place of the screen.
5. In **Rick's voice**, hear a sample of each voice and pick one. Pocket TTS sounds the most natural, and you download Portuguese, English or both; Supertonic is a smaller download with the two, and those of Windows need none. All of them are free and work without internet. Rick answers in the language you speak to him.

![Rick's settings: what is ready, the quick requests and the AIs with where each one runs, and the voices to choose from](docs/images/rick-settings.png)

With more than one AI on, the first is the main one and the others are the spare, for when it is out or at its limit. The spare goes on with the same conversation, and Rick says why he changed. One at its limit is tried again after 10 minutes, and one that did not answer after 1.

| AI | What it uses |
|---|---|
| Claude Code, Codex | The program and the account you already have, within the limits of your plan |
| Copilot CLI | Your Copilot plan, with the sign-in of the GitHub CLI |
| Ollama | A model on this computer. Nothing leaves it, but it gets more wrong and is slow without a good graphics card |
| Anthropic, OpenAI or Google | An API key, charged by use and kept in the Windows Credential Manager. Not tried with a real key yet |
| Grok Build, Antigravity | Experimental: each has to pass a test on your computer before it can be turned on |

### Talking to him

The ball says what he is doing: still, the microphone is closed; drifting, it is open; swelling, he hears you; turning, he is thinking. After an answer the island goes back to its size and the microphone stays open for a while, so just go on talking. Click the ball to see the last answer again, with its undo. With his view open, a click on it closes the microphone, and so does a silence of 1, 2 or 5 minutes.

He understands Portuguese, English and other European languages. The keyboard button is for when you would rather type, sums and conversions included. With the microphone closed, a field under each answer lets you go on typing.

When an AI fails, he says which one and offers what helps: sign in, try again or choose another. Before anything that needs your permission, the button says what it will do, such as *Move 3 items*, and it is red for deleting, restarting and shutting down.

He remembers what you were talking about, however long it gets, so "make it 10" works after a pause, a failure or a change of AI. Simple orders count too: after `timer 20 min tea`, he knows what to make 10. There is no conversation to open or close, and "forget this conversation" deletes the one of now.

### What he remembers

Tell him something once, such as "I moved to Recife" or "Ana is my boss", and he knows it from then on, with any AI. He keeps it without asking, on this computer, and it is all in **Settings, Rick, Memory**, where you correct it, forget it, let only a local AI see it, or turn off **Keep by himself**. Passwords never get in, nothing read from a file, site or connection does, and health, money, religion, politics and intimacy stay out unless you ask.

On his answer, scroll up or click **Earlier** to read what was said before. He also remembers what you talked about on other days, so "go on with that trip" and "what did I ask you yesterday?" work, also after the computer restarts. Conversations are kept on this computer for 30 days, or 7, 90 or for good, in the same page, where you delete a request, a day, or everything with **Delete memories and conversations**. When he read something from a file, site or connection, his answer is not kept, only what you asked.

In the same page, **Know this computer** lets him answer "does my PC run this game?". It is off until you turn it on, and *See all that goes* shows every piece: Windows, processor, graphics card, memory, drives, screens, browser and the programs he opened for you. Never names of the computer, of files or of people.

### What he can do

| | For example |
|---|---|
| **Reminders, timers and notes** | "Remind me of the power bill tomorrow at 9", "put it off to 7 pm", "add 2 minutes to the timer", "what do my notes say about the trip?" |
| **Sound, music and screen** | "Volume 30", "turn Spotify down", "play it on the headphones", "next song", "take a picture of the screen" |
| **Weather** | "Will it rain in Tokyo tomorrow?", "add Recife", "make Lisbon the main one", for any city |
| **Messages** | "Who wrote to me?", "what did Ana say?". The island reads them to you, and the AI never gets the text |
| **Agents and GitHub** | "What is left of Claude?", "did any agent finish?", "how are my PRs?", "run the checks again" |
| **System** | "How much is the island taking?", "how much disk space is left?", "eject the USB stick", "measure the internet" |
| **Settings of the island** | The theme, the notices, the quiet hours, the breaks in games and the power plan |
| **Computer** | Wi-Fi, Bluetooth, microphone, keep awake, lock, sleep, restart and shut down |
| **Files, on any drive** | Find, open, move, copy, rename, make and delete: "put yesterday's PDF in Documents" |
| **Read a file** | "What does the contract in Documents say about the deadline?", for text and Word files. PDF is not read yet |
| **Programs, games and sites** | Open any program installed, the games of Steam and Epic, and sites by their name: "open Discord", "open Counter-Strike", "open YouTube in Edge". Look for something inside a site: "play Queen on Spotify" opens the search ready. Show, minimize and close them too |
| **What is on the screen** | "Open the second video", "click Home", "go to the Gmail tab", "go back", in the window in front. "Play Queen on YouTube" starts the first video |
| **Your names for things** | "When I say CS, open Counter-Strike 2". He also learns when he finds out what a name opens, and shows it |
| **Memory** | He keeps by himself what matters about you, or what you ask: "remember that I prefer short answers" |
| **Your other systems** | "How much did I spend on groceries this month?", in what you [connect](#connecting-your-systems) to him |

One request can have several of these. Simple orders, such as `timer 10 min` or `open Discord`, are done at once and without any AI. When a name could be two programs, or none, it goes to your AI.

He speaks up to about 50 words. When there is more to tell, such as a summary or a list, he says the conclusion and shows the rest on the screen, with bars when the amounts can be compared. **Read it all**, or asking for it, reads the rest aloud.

### Quick requests

In **Settings, Rick, AI, Quick requests** you can download a small model that takes care of simple requests in Portuguese and English right on the computer, in some thousandths of a second and without spending your AI: volume, brightness, music, timers, theme, the weather, the battery, how much the island and your computer are using, who wrote to you, your agents and your pull requests. What it is not sure about goes to your AI. A small mark under each answer tells where it came from: a computer, or a cloud for an AI of the internet.

It needs neither Ollama nor any other program, and Rick does those simple requests with it even when you have no AI at all; the introduction of the first use suggests it. There are two to choose from, and none comes by itself: [EmbeddingGemma](https://huggingface.co/google/embeddinggemma-300m) by Google, the recommended one, under the [Gemma Terms of Use](https://gemma.ai/resources/terms/), and [multilingual-e5-base](https://huggingface.co/intfloat/multilingual-e5-base), under MIT.

### Your instructions and routines

In **Settings, Rick, Instructions** you write how he should act, such as "amounts in dollars, the number first", and every AI follows it. A routine is one request that stands for several steps: "good morning" can tell the weather and today's reminders and open your music. Instructions allow nothing: what he may do by himself is still in Permissions.

### Connecting your systems

In **Settings, Rick, Connections** you connect systems that offer [MCP](https://modelcontextprotocol.io), once for every AI. Give the address or the program, or paste the settings you use in another app, with a key or by signing in with the browser. The island then lists what the system can do, and you choose:

- **What he may use.** Only what the system says that just reads comes turned on. What is off does not exist for the AI.
- **How each one goes:** just does it, or asks. Deleting confirms with a click until you change it, because there is no Recycle Bin on the other side. A tool that creates, changes and deletes is split, so each has a permission of its own.
- **Where the data goes:** any AI, or only one that runs on this computer.

If a system changes something you had allowed, it is paused until you look at it again.

### How much he asks

| Mode | What it does |
|---|---|
| **Automatic** | Does what is easy to undo, and asks for the rest |
| **Accept files** | Also makes, edits, moves and renames files without asking |
| **Manual** | Asks before any change |
| **Plan** | Shows every step, and starts only with your OK |
| **Unrestricted** | Does the rest without asking, and also writes scripts, at your own risk. Deleting and running a script still wait for a click, and after reading the screen or a text he says what he is about to do and leaves 10 seconds to cancel. It has to be unlocked, and lasts as long as you choose: 15 or 30 minutes, an hour, a day or until you turn it off |

In **Settings, Rick, Permissions**, *What each mode allows* opens the whole table.

**See and click on the screen** is in the same page, and comes turned on. Rick looks only when a request needs it, only at the window in front, and never at banks, payments, screens with a password, password managers, the security of Windows or programs of the administrator. A button that buys, sends, publishes or deletes waits for your click in every mode, and he does not type in fields.

Some questions have **Always allow**, for one action in one place, such as making files in Downloads. It never covers deleting, reading a file, running or turning off, and stops counting after he reads a text from outside. The list is in the same page, where you take it back.

In **Settings, Rick, Start** you choose how he looks: lights, smooth, liquid metal, a black hole or metaballs, with or without eyes that follow the mouse. While he waits he breathes, floats, does both or stays still, and now and then makes a gesture, such as stretching or looking around, which can be turned off. All but the lights need a graphics card. The metaballs are powered by [Paper Shaders](https://shaders.paper.design) (Apache 2.0).

In **Settings, Rick, Rick's voice** you choose the sounds he makes when you call him with the shortcut: creature, drops, wood, glass, silk, cosmic, or none.

The ball of Rick has a colour for each mode: green for Manual, blue for Plan, his usual colours for Automatic, purple for Accept files, and red only for Unrestricted.

- **Answering by voice** works with the microphone open: "yes", "allow", "no". After he read a text, such as what comes from a connection, a yes needs his name: "Rick, allow".
- **Deleting** goes to the Recycle Bin, shows each file and always asks, in every mode. It takes a click: a voice could come from the television. So do restarting and shutting down.
- **Files he writes** are texts and pages (HTML, CSS, SVG, JSON, XML and YAML), up to 20,000 letters, or 4,000 with Ollama. When he asks, the whole text is there to read. After he read a text, opening a page of this computer asks too, because a page can use the internet.
- **Editing** changes one piece of a file, after showing the before and after. The old version goes to the Recycle Bin.
- **Running a script** (PowerShell, .bat, Python or JavaScript) exists only in Unrestricted. The whole script is shown first, it takes a click every time, and it cannot be undone.
- He never opens downloaded programs or installers, never writes a new file over another, and stays out of the folders of Windows, of programs and of passwords.
- What goes to the AI is in [Privacy](#privacy). Your voice is written down on this computer and never leaves it.

How he works inside, from the microphone to the permissions, is drawn in [Rick's architecture](docs/rick-arquitetura.md) (in Portuguese).

The voice is made with [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [Parakeet](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) by NVIDIA (CC BY 4.0), [Silero VAD](https://github.com/snakers4/silero-vad) and [Smart Turn](https://huggingface.co/pipecat-ai/smart-turn-v3) by Daily (BSD 2-Clause).

The voices Rick can speak with are [Pocket TTS](https://huggingface.co/kyutai/pocket-tts) by Kyutai (CC BY 4.0; the voices come from [VCTK](https://datashare.ed.ac.uk/handle/10283/3443) and Alba MacKenna, CC BY 4.0, and from a donation, CC0) and [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone ([OpenRAIL-M](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE), with rules of use), besides those of Windows. The samples in `src/voices` were made with them.

## Gestures

| When the island is | Do this | To |
|---|---|---|
| Closed | Click | Open the current activity |
| Closed | Swipe sideways | Change or dismiss the activity |
| Closed | Pull away from the screen edge | Open it |
| Closed | Push towards the edge | Dismiss the notice, or put the island out of the way: a thin line stays. A click on it, the keyboard shortcut, **Show the island** in the tray or an important notice brings it back |
| Closed | Press and hold | Go to the hub |
| Closed | Drag with the right button | Move it to another side or corner of the screen |
| Closed | Scroll | Change the volume |
| Open | Push back towards the edge | Close it |
| Open | Two-finger swipe sideways | Change tabs |
| Open | Drag an icon of the bar sideways | Change the order of the tabs |

## Keyboard

`Alt + Win + I` opens and closes the island from any app. Change it or turn it off in Settings, Shortcuts. There you can also give keys to hiding or showing the island, muting the microphone, a new note, a new timer, capturing an area or the whole screen, starting, stopping and pausing a recording, and talking to Rick, and see every gesture and key. Combinations that are free in Windows are suggested, and Print Screen can be used alone.

While you choose what to capture, Enter captures and Esc gives up.

| Key | Does |
|---|---|
| Arrows | Move between controls and tabs |
| Enter or Space | Press |
| 1 to 9 | Go straight to a tab |
| Backspace | Go back |
| Alt + arrows | Move the tab in focus, in the bar or in the settings |
| Esc | Close and return to the app you were in |

To quit, use the tray icon and choose **Quit Dynamic Island**, or go to Settings, General.

## Install

Download the installer from [Releases](https://github.com/henriquemachado1993/dynamic-island/releases). This repository is public, so anyone can download it, without an account.

Run `Dynamic Island_<version>_x64-setup.exe`. It installs for your user only, without asking for administrator rights, and brings WebView2 if Windows does not have it. Nothing else is needed: what is optional is offered by the checkup in the settings.

The installer has no Windows certificate yet, so Windows may show the SmartScreen warning "Windows protected your PC". **More info** and then **Run anyway** goes on.

What changed in each version is in Settings, General, **What is new**, also without internet. After an update a notice leads there.

The island can look for new versions each time it opens, and once a day while it stays open. Turn it on in the introduction or in Settings, General, where you can also look at any time. It tells you when there is one, a dot stays on the settings until you update, and **Update** downloads it, closes the island and opens the new one, with settings and connections kept. Only an installer signed with the project's own key is accepted.

If you prefer to do it by hand, run the newer installer over the one you have. Uninstalling also takes the island out of Claude Code's hooks and of what starts with Windows.

## Requirements to build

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

To build the executable at `src-tauri\target\release\dynamic-island.exe`:

```powershell
npm run tauri build -- --no-bundle
```

The version is set only in `package.json`. It appears at the end of the general settings, in the tray and in the properties of the executable. Publishing a version changes it (see below). To change it without publishing, for example to the next minor version:

```powershell
npm version minor --no-git-tag-version
```

To build the NSIS installer, in `src-tauri\target\release\bundle\nsis`:

```powershell
npm run build
```

Run the interface tests with `npm test` and the Rust tests from `src-tauri` with `cargo test`.

## Publishing a version

Each release carries `latest.json`, which tells the installed islands about it, and an installer signed with the project's private key. The key is made once:

```powershell
npx tauri signer generate -w "$HOME\.tauri\dynamic-island.key"
```

The content of `dynamic-island.key.pub` goes in `plugins.updater.pubkey`, in `src-tauri/tauri.conf.json`. The other file is secret: never commit it, and keep a copy somewhere safe. Without it, the islands already installed can never be updated again.

Then, with everything committed, one command does the rest:

```powershell
npm run release -- 0.4.0
```

Instead of the number, `patch`, `minor` or `major` raises that part of the current one. It checks that nothing is missing, runs the tests, builds, asks for the key's password, checks the signature as the islands will, shows what the release will say and asks before publishing. Until that question nothing leaves the computer, and giving up puts the version back. Then it commits the version, pushes, publishes and compares what went online with what was made.

What the release says comes from the messages of the commits since the last one: `feat`, `fix` and `perf`. If GitHub fails halfway, `npm run release` goes on from there.

What the island itself says is in `src/settings/version-news.js`, in each language. Write it along with the change, in the entry called `next`: the release gives it the number and the day, sends it in `latest.json`, and does not start while it is empty.

## Adding a language

1. Copy `src/lang/en.js` to a file named after the language code, such as `es.js`, and change `LANGUAGES.en` to `LANGUAGES.es`. Add the same code to each version in `src/settings/version-news.js`.
2. Translate the texts. Keep the keys and the blanks in braces, such as `{n}`. A text that depends on a count can have one version for each plural form of the language.
3. List the file in `src/index.html`, `src/capture.html` and `src/mark.html`, next to the others.

It then appears in the settings. `npm test` reports any missing text or blank.

## Following agents

![A notice that Copilot finished, with the start of its answer, above a permission request from Claude Code and the other conversations](docs/images/agents.png)

In the agents tab, open **Agents** and choose which ones to follow. The island reads the files where they keep their conversations, on this computer: `~/.claude/projects`, `~/.codex/sessions`, `~/.copilot/session-state`, `~/.grok/sessions` and the `brain` folder of each Antigravity app in `~/.gemini`. It never changes them. These formats change without notice, so an update of an agent may hide part of a conversation.

To also answer permissions, connect to Claude Code. This adds the island to the hooks in `~/.claude/settings.json`, next to the ones you already have, and keeps a copy of the original as `settings.json.before-ilha`. Turn it off in the same place to take them out again.

Codex can be answered too, with **Answer permissions from here** under it. This adds the island to `~/.codex/hooks.json` in the same way, and Codex only uses it after you open it, type `/hooks` and trust it. While the island asks, its terminal shows no question: after 1 minute without an answer, it asks there. It has no "always allow" to offer.

What each one lets the island show:

| | Claude Code | Codex | Copilot CLI | Grok Build | Antigravity |
|---|---|---|---|---|---|
| Steps | As they start | When they finish | As they start | As they start | As they start |
| Plan | Yes | Yes | No | Yes | When it keeps a list of tasks |
| Limits | Yes | Yes | Yes | Not yet | Not yet |
| Answer permissions | Yes | Yes, once turned on | In its terminal | In its terminal | In Antigravity |

Grok Build and Antigravity are experimental: neither has been tried here with the agent itself yet. If you use one, please open an issue telling how it went.

- **Grok Build** was written from [its public source](https://github.com/xai-org/grok-build). Grok on the web, on the phone and on X is not followed.
- **Antigravity** covers the terminal agent (`agy`), the desktop app and the editor. Google does not document its files, so it was written from what other open source projects found in them, and checked against the sample conversations they publish. Older versions of the terminal agent write them only when each answer ends, so their steps may show up late.

- A permission request waits up to 2 minutes (1 for Codex) for an answer in the island, then goes back to the terminal. It also goes there when the island is closed, hidden by a full screen app or has that notice turned off.
- A request that does not fit has to be read to its end before it can be allowed, and the buttons only answer after it has been on screen for a moment, so a double click never answers the next one.
- Requests too long to show in full can only be approved in the terminal.
- If you move or rename `dynamic-island.exe`, open it once: it corrects the connection and the start with Windows.

## GitHub

![A notice that CI failed above the GitHub tab, with reviews waiting, notifications and pull requests](docs/images/github.png)

Turn it on in the GitHub tab. The island asks through the [GitHub CLI](https://cli.github.com) (`gh`), with the account signed in there, and never reads or stores a token. The checkup in the settings installs it and opens its sign in.

- It reads every 3 minutes, and every minute while checks run or its card is open, so news can take that long. Each reading starts `gh`, which costs more than everything else the closed island does.
- Only github.com, up to 15 pull requests in each list and the first 100 checks of each one.
- Approving and merging are left to the site.

## Messages

Turn them on in the messages tab. The island reads the notifications Windows shows and keeps only the ones from chat apps.

- Notifications must be on for the app or site. In Teams, choose the Windows style in its notification settings.
- The button opens the app or site, not the exact conversation, and replies are written there: Windows does not let other apps do either.
- Windows does not tell which site a browser notification came from. The island finds it in the user's own notification record, an undocumented file it only reads, so an update of Windows may stop sites from being recognized.
- To avoid seeing each message twice, turn off that app's banners in the Windows settings and keep it in the notification center.

## Claude Code usage limits

Limits are shown by what is left. In the Limits page of the agents tab you can choose what was used instead, and the first tab, the closed island and the notices follow. The color always tells how close the end is.

The island runs `claude -p "/usage"` every 15 minutes, and when you open the tab, unless the agents tab is hidden. It never reads or stores a token. The checkup in the settings installs the CLI with winget, after you confirm, and opens its sign in. To do it yourself:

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
| Weather | [Open-Meteo](https://open-meteo.com) | Your coordinates rounded to about 11 km, and the cities you add; the same for its air quality service, only with the weather tab open. On by default; turn it off in the settings |
| Lyrics | [LRCLIB](https://lrclib.net) | Song title and artist |
| Claude limits | Your own Claude Code CLI | Whatever the CLI sends; only if it is installed and the agents tab is shown |
| Limits of the other agents | OpenAI, GitHub, xAI or Google, through your own Codex, `gh`, Grok or Antigravity program | Only the question of how much of your plan is left; for the agents you follow, with their limits on screen or when you ask Rick, at most every 5 minutes. For Copilot, GitHub does not document this question, and it may stop working |
| GitHub | GitHub, through your own `gh` | The search for your pull requests and notifications, and what you press: run again or mark as read. Off until you turn it on |
| Answer time (ping) | Cloudflare, at 1.1.1.1 | An empty ping every 3 seconds, only while the internet page of the system tab is open. Off until you turn it on |
| Speed test | [Cloudflare](https://speed.cloudflare.com) | Meaningless bytes, for about 17 seconds. Only when you press Measure |
| Exchange rates | [Frankfurter](https://frankfurter.dev) | Nothing about you: the same table of rates everyone gets, at most twice a day. Only when you type a conversion of money |
| New versions | GitHub, where the releases are | The request for the newest version, when the island opens and once a day, and the download when you press Update. Off until you turn it on, except when you press Look now |
| Rick, the assistant | The AI you turn on: Claude, Codex, Copilot, Grok or Antigravity, through the program of each that you already use; Anthropic, OpenAI or Google directly, with an API key kept in the Windows Credential Manager; or Ollama, which stays on this computer | Your request, the time, what Rick remembers about you (turned on with him; it is in Settings, Rick, Memory, where you can turn it off), the last things said in the conversation, with the last three simple orders done without any AI (never the text of a note), when the AI in use did not hear them (what a local AI heard goes to one on the internet only if you allow it, and never what is marked to stay on this computer), up to 20 things said on other days when an AI opens, and others when the request needs them (turned on with him, and turned off in the same page), what this computer is made of if you turn that on (off until then), and what the request needs, such as your reminders, the notes with the words you said (without the lines that seem to have a password), the names of the files he looks for, the names of your open programs and of those like the one you ask him to open, the weather of a place you name, what is left of the limits of your agents with the project and the branch of each conversation, the titles of your pull requests and GitHub notifications, what the System tab shows when you ask about it (such as the name of your Wi-Fi network, your drives and devices, and the programs using sound or a port), or who wrote to you, only by first name and app (never what a message says: the island itself reads it to you), the names of the buttons, links and tabs of the window in front, with the site it is in, when the request is about the screen (never what is written in a field, nor banks, payments and screens with a password; turned on with him, and turned off in Settings, Rick, Permissions), or the text of a file you let him read (never one that seems to have a password). Off until you turn it on, for each AI |
| Rick's quick requests | Hugging Face and, for EmbeddingGemma, GitHub, once, when you download it | Nothing but the request for the files. What you say to it is understood on this computer (a site you ask him to search gets the words you said, as if you had typed them there), and only what it does not understand goes to the AI you chose. A city you ask about that is not in your list is looked for in Open-Meteo |
| Rick's connections | The systems you connect, at the address you type, and the page where you sign in to them. A program you connect runs on this computer and may use the internet by itself | What a request needs, with the key or the sign-in of that system, kept in the Windows Credential Manager and never given to an AI. What comes back goes to the AI in use, unless you choose only AI on this computer. Your instructions and routines go to it too. None until you add one |
| Rick's voice | GitHub and Hugging Face, once, when you download it, and once more if a new version of the island adds a part to it. The same for each voice of Rick you choose to download | Nothing but the request for the files. The sound of your voice never leaves the computer and is not kept: only the text goes to the AI you chose |
| Installing the program of an AI or GitHub CLI, from the checkup or the settings of Rick | winget, from Microsoft | The name of the program to install; only when you confirm |

- Messages are read on this computer, only after you turn them on, and are never stored nor sent, also when Rick reads them to you.
- Agents' conversations are read only while you follow that agent, kept in memory and never sent. If you ask Rick about them, his AI gets the project, the branch and how each one is going, and nothing of what was said. Claude Code's requests travel through a local named pipe.
- To find the site behind a browser's music or video, the island reads the names of the browser's windows and tabs and the address of the open tab, only when a new song or video starts. Nothing is kept or sent.
- The problem log is off until you turn it on. It keeps errors and codes in a file on this computer, up to 512 KB, and is never sent: you open, copy or delete it in Settings, General.
- The equalizer computes loudness levels from the system audio. Nothing is recorded.
- Clipboard history lives in memory and is gone when you quit. Only pinned items are saved.
- Content that an app marks as private, as password managers do, is not kept.
- Notes, reminders, settings, timers and the shelf are stored on this computer. A link in a note opens in your browser only when you click it.

## Limitations

Replying to messages, meetings from other apps, the webcam in a recording, airplane mode and frames per second in games are not supported. The battery of each AirPod and of the case is not read separately. A DualSense or DualShock 4 on Bluetooth only tells its battery while a program such as Steam has it in its full mode.

## Project layout

| Path | Contents |
|---|---|
| `src/` | The interface: plain HTML, CSS and JavaScript, no bundler. One folder for each part, such as `notes/` or `capture/`, and `core/` for what they share |
| `src-tauri/src/` | Rust: window behaviour and Windows integration (media, audio, clipboard, files, system) |
| `tests/` | The interface tests, in the same folders as `src/` |
| `scripts/` | What builds, signs and publishes a release. `hunch/` teaches Rick's quick requests, and `readme/` takes the pictures of this page again |
| `docs/` | How Rick works and why, in Portuguese |
| `mockup/` | The HTML mockups the designs started from |
