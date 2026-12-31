# Memory

Decisions and findings that the code does not explain. Keep it short: one line each, remove what stops being true.

## Decisions

- WhatsApp and other chats: read and open only. Replying would need WhatsApp Web automation, refused for its risk to the account (2026-12-22).
- Logos are the official files, never drawn. Brands missing from the open sets (Disney+, Globoplay) are told by their name.
- Weather is automatic, from the Windows location and never from the IP address, which would go to one more service. A picked city wins. The other places are asked for only with the tab open, all in one request, and the details only when seen (2026-12-25).
- Video sites have a player of their own (`video.js`), and YouTube stays with music, because it is as much for one as for the other (2026-12-29).
- Lyrics, messages and the Claude Code hooks stay off until the user turns them on.
- The default shortcut is Alt + Win + I: Ctrl + Alt + Space was already taken by another app.
- An island is for a two second look: agents open as a small card, and the whole conversation stays behind a button (2026-12-22).
- Codex and Copilot are followed by their files, without touching their settings. Answering Codex is one more switch, off by default (2026-12-23); Copilot's permissions were left for later, as were calendar, meetings and replies to messages.
- The island is also for people who do not code: coding tools are optional, never shown as missing in everyday use, and anything new for coders goes in `CODER_TABS` (2026-12-22).
- GitHub goes through the user's `gh`, off until turned on. Approving and merging stay out: too easy to click by mistake. The branch and pull request are on the agent's card since 2026-12-22.
- Notes and reminders are kept through `collection()` (`records.js`), local for now. A cloud database was asked for later, only if the user sets it up: the local copy stays the main one, the cloud sends and receives through `changedSince` and `merge`. What only matters to one computer, such as which reminders it already announced, stays out of the records (2026-12-22).
- A working agent shows its still logo and, beside it, the animation of its own program, picked by the user over the turning logo. Claude's is the three balls ("Nodes") of its app, made again in CSS and not copied. Codex and Copilot follow their open source; Grok (from a community copy) and Antigravity (from what a user wrote) were never seen for real (2026-12-23).
- Permissions: a double click on Allow used to approve the next request in the queue too, tried with a real `git push --force`. The buttons now wait 0.7 s after any change in what is asked (2026-12-23).
- Reminders: attention and urgent never leave the island by themselves, because missing one is worse than being bothered. Over a full screen app only the alarm sounds.
- GitHub notices: a conversation is told once, because GitHub keeps the reason "mention" for every later comment. Nothing older than a day is news (2026-12-22).
- Airplane mode and energy saver were left out by the user: Windows has no official way to switch them. Frames per second too: it needs a special permission (2026-12-22).
- Ports in use lists only the user's own work (known runtimes, databases, and programs outside the installation folders): the rest is dozens of ports of Windows, Discord and Steam. Containers can be opened but not ended, because one program holds them all.
- Exchange rates come as a whole table and never as one question, so the service does not learn what was converted.
- Each screen has its own brightness slider: one for all changed the laptop and the monitor together, which the user did not want (2026-12-22).
- The island stays on the top or bottom edge. The middle of the sides would need a vertical design.
- Power plan: off by default, because it changes the whole computer. It acts only when a game or a pause begins or ends, so a plan picked by hand is respected. Outside games it is Balanced, as the user asked, and not the plan from before (2026-12-22).
- Covering a browser's tabs is solved by pushing the island to the edge. Shrinking by itself over a maximized window was offered and left out by the user (2026-12-23).
- The line of the tucked island takes clicks, so one click brings it back. A double click was left out: the first one already opens the island, or reaches the window behind (2026-12-23).
- Moving it is with the right button: swiping and holding with the left one already mean something else.
- Updates: off until turned on, because looking for them asks GitHub, and never installed without a click, because the island closes for some seconds (2026-12-22).
- Problem log: asked for by the user to bring evidence of bugs seen on other computers. Off by default, local and never sent. Text quoted by an error is taken out, because it may be a note or a message (2026-12-23).
- Screen capture stays on the computer: no upload and no webcam in the video, left out on 2026-12-23. The microphone starts off, and throwing a recording away asks first.
- The capture shortcuts come off like the others, with free combinations offered: Win + Shift + R, Win + Shift + S and Win + Alt + R belong to Windows (2026-12-23).
- The introduction of the first use: each choice counts at once, closing it keeps the step and skipping ends it for good. Starting with Windows comes on by the user's choice, but is only done with Continue, so nothing changes in Windows unseen. An AI picked there replaces the one picked before, instead of leaving it as the spare (2026-12-25). It has three cards (everyday, with an assistant, for coding), an idea of the user; in everyday use Rick is only an invitation at the end. An agent installed there is followed at once, except Claude Code, because following it changes a file of the user (2026-12-29).
- Tips on buttons are ours (`button-tips.js`), because those of the browser cannot be styled and stay behind. Only what has no name on screen gets one: a tip that repeats the text beside it is noise (2026-12-25).
- The weather tab has the sky as the ground of the whole island, in every theme, moving gently at the rate picked for what moves. The user preferred it to a sky only at the top and to a still one (2026-12-25).
- Open-Meteo has no official warnings, and pollen only in Europe, so neither is promised (2026-12-25).
- Themes: each one is only a ground and a colour (`themes.js`), and the rest is worked out from them so that it reads. A colour half way between black and white cannot be a ground, so it is moved. Urgent reminders, screen capture and the tips keep their own colours in every theme (2026-12-25).
- The colour follows the theme, Windows or neither. Whoever used the island before the themes keeps the one they had picked, on black (2026-12-25).
- The app was called Ilha. Internal names keep it on purpose: changing the identifier `dev.ilha.app` would lose everyone's settings.

- Rick's connections (MCP): the island is the one connected, never the AI, so that all of them use the same systems through the same door. What the user may choose was asked to be free: even deleting can go without a question, after a warning. The client is ours, without the official library, because only the tools are used (2026-12-24).
- Rick's mode without questions became Unrestricted: it writes scripts, but running one and deleting always take a click, because a script that runs goes around every other rule (2026-12-24).
- Rick's conversation belongs to him and not to the AI, so a change of AI or a failure keeps the subject for a day. An AI at its limit rests 10 minutes. The reason of the change is told once. A button for a new conversation was tried and taken out: the user wants one conversation that never seems to start over (2026-12-25).
- Rick's past conversations are in a file of Rust and not in `collection()`: the page's storage is small and shared with the notes, so years of talk would keep notes from being saved. A cloud, if it comes, reads them from there (2026-12-25).
- Rick's quick requests ("Pedidos rápidos" on screen; a small model that picks one of a closed list of intents) come before the AI. They were called local shortcut until the user found it unclear: shortcuts are already the keys, and local is also Ollama. The user wants EmbeddingGemma as the main one; e5-base stays for who prefers MIT. The island never publishes a model: it downloads the original and cuts it here, because giving out a changed Gemma would bind us to pass on its terms (2026-12-26). The introduction suggests it, also to who has no AI: Rick then does what is simple (2026-12-26).
- Rick may see and do what the tabs do. Only ejecting a drive and ending the program of a port ask in Automatic. Left out by the user: lyrics, recording the screen, the brightness of one screen, and the shelf. Messages are the exception: their text is read by the island and never reaches an AI, which is why reading them asks nothing (2026-12-26).
- Rick opens programs and sites at once by their name, without an AI, and closing a program asks nothing in Automatic. A site asks only when its address carries something the user did not say. Seeing and clicking on the screen is on by default with a switch, as the user asked: an exception to "off until turned on" (`docs/rick-autonomia.md`, 2026-12-28).
- Rick learns by himself what a name opens, and shows it with an undo. "Always allow" is of one action in one folder, never for deleting, reading, running or turning off (2026-12-28).
- What buys, sends, publishes or deletes on the screen waits for a click in every mode, and Rick does not type in fields: left for later (2026-12-28).
- In Unrestricted, after a text from outside was read, he says what he will do and leaves 10 seconds to cancel, instead of asking: the user preferred to be told. The seconds begin after he speaks (2026-12-28).
- Rick's ball has looks to choose from, with the lights as the default, as the user asked, and eyes as a switch for any of them, on since 2026-12-29. Three discreet looks were refused: the user wanted it surprising. Only the metaballs came from a library, and only that effect of it: ours stayed after being seen beside theirs (2026-12-28).
- At rest Rick breathes and now and then makes a gesture, all on by default, as the user asked. Colours that turn without end stay only for the open microphone (2026-12-29).
- Rick's sounds are ours, six sets to choose from: the user disliked those of Windows and picked the creature, that murmurs, as the default (2026-12-29).
- The calendar opens from the date and shows the reminders. An event is a reminder that calls before it starts or has an end, and not another kind of record, so that every notice works for it. A normal one with an end finishes by itself when it is over, or a weekly one would never call again. Google Calendar and Teams were studied and left for later: the way in for both is a secret read-only link (2026-12-29).
- Banks are left out of the sites Rick opens by name: opening a wrong one is dangerous (2026-12-28).
- Where an answer came from is a small computer or cloud at the foot of it, explained only under the pointer, as the user asked (2026-12-26).

## Left for later

- Rick, the assistant, was published in 0.8.0. `docs/rick.md` is its official document: how it works, how to change it, the rules that cannot break, what was measured and what is missing. Works by text and by voice with Claude Code, Codex, Copilot and Ollama on the actions of the island and of the computer (files, programs, windows, sites, power). Grok and Antigravity were written from their public source and documentation and tried only against fake programs: friends of the user will test them. API keys of Anthropic, OpenAI and Google were tried against a fake server only. Missing: those proofs. Waking him with a phrase was postponed by the user: a click or a shortcut opens the microphone (2026-12-23). The movement of his ball alone says that the microphone is open, without a dot, as the user asked (2026-12-23). The ball is a shape of its own at the left of the closed island, also when idle and during notices, because beside an agent's logo it looked like one icon; the second activity stays at the right, on any side of the screen (2026-12-24). It sits straight on the wallpaper: the black disc behind it looked like a border, and the user picked the loose ball among six looks (2026-12-25).
- Next meeting with a button to join (from a private calendar link), copying text from the screen, and a backup file of notes, reminders and settings.

## Windows findings

- Codex runs its hooks through cmd or PowerShell, which read a quoted program differently: `cmd /d /c "..."` works in both. It trusts each hook by its place in the list and its content, so the island goes last, never writes that trust itself, and has to be trusted again if its path changes. Any hook that denies wins. Tried with 0.174.0 against a fake model on this computer.
- The microphone and camera record keeps apps that crashed "in use" forever, even after they are updated. Check that the program exists and is running (`device_user.rs`).
- Windows has no documented way to change the default audio device. `IPolicyConfig`, which its own settings use, does it without an administrator (`sound_output.rs`). FxSound takes the default back in 0.2 s but plays on the device that was chosen, so a test that changes the output and puts FxSound back leaves the user's sound somewhere else.
- Notifications do not say which site a browser spoke for. Only the undocumented `wpndatabase.db` does (`notification_site.rs`).
- Steam draws its own popups (windows titled `notificationtoasts_<id>_desktop`) and exposes no text to Windows. Reading it would take text recognition on the popup, so Steam was left out (2026-12-22).
- Notification events only reach packaged apps, so messages are polled.
- Only the thread that receives the shortcut may bring the window forward, and only at that moment (`shortcut.rs`).
- Browsers report media as "Chrome". The site comes from window titles, then tab names and the address, read through UI Automation. Chrome marks a tab with sound in its name, in the browser's language: "Audio playing", "Reprodução de áudio" (`media_source.rs`).
- A browser tells Windows of one media at a time, the last that began, and calls all of it music. HBO Max tells the series and writes the episode only in the tab, with a space that does not break in its own name; Prime Video puts its own name in the title; a live of Twitch has neither length nor seeking. Firefox marks a tab with sound by a button inside it, and its address bar is not an `Edit` but the one called `urlbar-input` (tried with Chrome and Firefox, 2026-12-29).
- Claude Code records edits made by shell commands too (`bashEditDiff`), next to those of its own tools (`structuredPatch`).
- Copilot writes quotas outside the plan as zero of zero: not a limit reached (`limits.rs`).
- Codex in VS Code leaves a file with only its first line each time it opens: 12 of them hid the last conversation with limits. The limits are asked instead: Codex's `app-server` (`account/rateLimits/read`), `gh api copilot_internal/user` (not documented by GitHub), `grok usage --json` and `agy usage --output-format json`. The first two were tried; the last two come from what Orca expects of them, and an old version could take the word as a question and spend the plan (`agent_limits/`, 2026-12-29).
- AirPods do not give Windows the battery of each side or of the case.
- Grok Build runs the hooks in `~/.claude/settings.json` too, so its conversations looked like Claude Code's. It sets `GROK_HOOK_EVENT` on them, and the island leaves those out (`agent_pipe.rs`).
- Antigravity's calls have no id: the results are the rows right after, in order. Its real store is a private SQLite, and `transcript_full.jsonl` is a copy for reading. `transcript.jsonl` has long texts cut (`antigravity.rs`).
- `gh` ends with 4 when signed out, but with 1 and "HTTP 401" when the token stopped working. With `GH_HOST` set and nobody signed in, it asks without an account and gets a 403 of too many requests (2.108, 2026-12-29).
- The winget packages of Codex and Grok bring Visual C++ along, and the one of Copilot, PowerShell 7 (370 MB).
- winget says no percentage when its window is hidden, only the address of what it downloads, and goes on when the island closes. The file on the disk jumps from empty to whole. How much came is known by Delivery Optimization (`delivery.rs`), which goes on downloading after winget is ended until told to stop, and forgets a file up to 4 seconds before winget says that it is installing (2026-12-29).
- The Bluetooth adapter is told apart by its own class or by the USB class E0/01/01: the sound of paired headsets hangs from it, so by its parts it looked like a sound device (`plugged.rs`).
- An external hard disk says it is fixed, like the ones inside: what tells it apart is the USB bus (`drives.rs`).
- The yellow border around what is captured goes away with `SetIsBorderRequired(false)`, without the permission Microsoft's page asks of Store apps. Tested on Windows 11 with the border on and off (`capture/source.rs`).
- The rules and the schema of Rick's actions go in a command line of at most 32767 letters. With 63 actions they passed it, and with 80 only names of fields shared by several kept them under it: actions with the same fields share one entry (`action_schemas`).
- A window over the whole screen makes Windows say a full screen app is running, so the island hid from its own dark layer (`overlay::OPEN`). An unseen window of another program does the same (`full_screen.rs`), and so did one of the island's size, 1360 by 800, on the proportions of a Full HD notebook at 150% (`place.rs`, 2026-12-31).
- A video whose size is not a multiple of 16 is read with filling, and its real size and row length are only known after the first picture (`video_file.rs`).
- After sleeping, the computer finds every USB device again. That is not news, nor is a screen turning back on (`hardware/mod.rs`).
- Temperature of any graphics card comes from `D3DKMTQueryAdapterInfo`, as in the Task Manager. In a remote session the card is listed twice and only the first has counters (`gpu.rs`).
- The Wi-Fi network's name comes from the connection profile: asking the card for it needs the location permission since Windows 11 24H2 (`radios.rs`).
- The internet going away comes from `NetworkStatusChanged`, so nothing is sent to find out. Waking up also looks like losing it: the page waits 10 seconds and starts over when the clock jumped (`warnings.js`).
- Windows has no function for the folder a program was started in: it is read from the process (`ports/owner.rs`).
- UI Automation reads the page of a browser only while the window is not wholly covered by another, and the first reading comes without the page: read again after half a second. Chrome's notices, such as the one to translate, are windows of their own (`sight/reader.rs`, tried with Chrome 159).
- Games of Steam are in the Start menu as `steam://rungameid/<number>`, among links to web pages, and not all of them are there: the whole list is in `appmanifest_*.acf` of each library (`store_games.rs`).
- Tauri refuses a whole command when one name is not in camelCase (`may_leave` for `mayLeave`), and only the problem log tells. A test compares both sides (`invoke-names.test.js`).
- Power plans are recognized by the number in `FriendlyName` (`powrprof.dll,-19` is Ultimate Performance): copies get a new id and the text changes with the language. Copying the hidden one needs no administrator (`power/plans.rs`).
- A controller does not count as input in `GetLastInputInfo`: a game has to win over an untouched computer (`power/mod.rs`).
- A DualSense on Bluetooth sends no battery until a program asks for its full mode. Asking would break games that read the simple one, so it is not done (`controllers.rs`).
- The updater ends the program with `exit(0)`, so `RunEvent::Exit` never comes: what has to be undone goes in `on_before_exit` (`updates.rs`).
- The uninstaller calls `dynamic-island.exe --clean-up` (`clean_up.rs`), which only takes out what points to that same copy: the one being developed and the installed one can live side by side.
- Ollama drops the oldest messages without a word when a conversation passes its room, and then makes up what was in them. `prompt_eval_count` counts all of it, also what was cached. A test of this has to ask only at the end for something told at the start: a model copies the form of its own last answers, and seems to follow an instruction it lost (`real_long_talk`, 2026-12-25).
- `ollama list` opens the app of Ollama when it is closed.

## Performance

- Drawing is what costs: a CSS animation without end redraws the transparent window at the screen's rate. An agent's logo turning took 14% of a core, and 4% in 30 steps a second, looking the same. Even so it follows the monitor by default since 2026-12-22, as the user asked: only while an agent works or music plays, and 30 is in the settings. A test keeps every endless animation in steps, or at the pace the user picked.
- With the monitor at 180 a second, one working agent on the closed island takes: Claude 15% of a core (5% at 30 a second), the same as the turning logo before; Codex 10%, Antigravity 3%. Copilot took 20% with its arc at the monitor's rate, so that one stays at 30 (2026-12-23).
- The sky of the weather tab, with the monitor at 180 a second, takes about 25% of a core while that tab is open (10 to 13% at 30 and 60 a second) and nothing out of it. Measured in the release build (2026-12-25).
- Each `gh` reading takes about 300 ms of CPU, more than the closed island in the same minute. That is why it is read every 3 minutes.
- Measure with animations forced on: a remote session turns them off and draws about 30 times a second, which hides the cost (2026-12-22).
- Programs share memory, so adding up their working sets counts it again: 417 MB for an island that takes 107. The page of the island uses the private working set, as the Task Manager does. One reading takes about 5 ms, every 2 seconds, only with that page open (2026-12-24).
- The looks of Rick's ball drawn by the graphics card cost about what the lights do, 17 to 27% of a core at 180 pictures a second and 10 to 15% at 60, and nothing while still. The four previews in the settings follow the rate the user chose, never a lower one, and took 111% of a core until the place they are drawn stopped changing size for each: now 43 to 56% at 180, 17% at 60; with the metaballs, 71 and 32%. Without a card they took 120 to 155%, so then the lights are used. `failIfMajorPerformanceCaveat` does not notice a missing card in WebView2: the name of the renderer does. Measured with an RTX 4070 Super; an integrated card was not tried (2026-12-28).
- Rick breathing at every picture of a monitor of 180 cost 37% of a core with the gestures, though each one moved the edge 0.007 of a point. Drawn only when the difference can be seen, 9 to 11%; 1 to 2% with nothing moving (test copy, 2026-12-29).
- Most of the memory, about 100 MB, is WebView2 itself; the Rust side takes about 6 MB.
- Recording the whole screen at 30 pictures a second takes about 2.4% of a core, because the graphics card compresses it, and about 0.5 MB a second.

## Testing

- A test copy ended by force leaves its WebView2 holding the data folder for some seconds, and the next start fails with 0x800700AA.
- To test beside the open app, build with another identifier: `npx tauri build --debug --no-bundle --config <file with {"identifier":"dev.ilha.teste"}>`. The agents' pipe is shared, so hook events may reach either one.
- A first use on a clean computer is tried in Windows Sandbox. It has no winget (installed from its GitHub release), UAC is off, so the permission of Windows cannot be tried there, and the argument for scripts only works by policy: `HKLM\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments`. Installers in MSI take minutes until `VerifiedAndReputablePolicyState` is 0 (2026-12-29).
- `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` opens the real page to scripts.
- A test copy started with another `USERPROFILE` (with `AppData/Local`, `AppData/Roaming` and `Downloads` inside, or WebView2 does not open) and another `USERNAME` has its own agents, hooks, downloads and pipe.
- Grok Build was written from its public source and Antigravity from other open source readers, without having either (2026-12-22). Antigravity was checked against the sample conversations in `tenequm/pond`, `entireio/cli` and `jazzyalex/agent-sessions`; older helpers there start like a conversation of the user, so they show up as one.
- An update can be tried for real beside the open app: build two versions with `--debug --config` giving another `productName`, `mainBinaryName`, `identifier`, `version`, a throwaway key and a local address with `dangerousInsecureTransportProtocol`. `mainBinaryName` matters: the installer closes whatever runs with that name.
- Never checked on real hardware: battery notices, Bluetooth connecting, camera in use, monitors with different scales, ejecting, controllers' battery, turning radios off, a game from start to end, capturing with two screens or different scales, a voice in the microphone of a recording.
