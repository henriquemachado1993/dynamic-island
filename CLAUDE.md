# Dynamic Island

Dynamic Island for Windows: Tauri 2, Rust, and plain HTML/CSS/JS with no bundler or framework.

Past decisions and Windows quirks are in @MEMORY.md. Add to it only what the code cannot show.

## Git

- Do not create new branches unless I ask you to.
- Commit messages in English, in Conventional Commits format (`feat:`, `fix:`, `docs:`).
- PR descriptions should be concise and informative, without excessively long texts.

## Commits and versions

The release notes are the first lines of the commits since the last version, one line for each (`scripts/release-notes.js`). The body is not shown.

- One commit for each change someone would notice. Never gather several fixes in one: split them before committing, each with its test.
- `feat:` goes under "New"; `fix:` and `perf:` under "Fixed and improved". `docs:`, `test:`, `refactor:` and `chore:` are left out, so use them for what the user of the island does not notice.
- Write the first line for whoever uses the island: what changed for them, not the file or the function. Details go in the body.
  - Good: `fix: urgent reminders return after being left for the list`
  - Bad: `fix: call dismiss() in A.reminders`, `fix: several bugs`
- A fix for something not published yet goes as `chore:`: nobody had that bug.
- Every `feat`, `fix` and `perf` is also written in `src/settings/version-news.js`, in the entry called `next` (make it when there is none) and in every language, for who does not code: what changed, and where it is. The release refuses to start without it, and gives it the number and the day.

When to publish, always from `main` with everything committed:

- `patch` (0.3.2 to 0.3.3): only `fix` and `perf` since the last version. Soon after a serious bug is fixed, such as lost data, a full disk or a missed reminder; small ones can wait and go together.
- `minor` (0.3.2 to 0.4.0): there is at least one `feat`.
- `major` (to 1.0.0): only when I say so.
- Nothing but `docs`, `test`, `refactor` or `chore`: no version.

When finished work is worth a version, say which one and why, and give me the command. Never change the version or publish by yourself.

## Code

- Use clean code.
- Small files and functions. Put a new feature in its own file instead of growing `src/core/app.js` or `src-tauri/src/system.rs`.
- Unique, easy-to-search names — no "handler," "data," or "manager".
- Every bug fix gets a test, except for database migrations.
- Interface text never goes in the code: add it to every file in `src/lang/` and show it with `tr('key')`. Read it while drawing, not into a constant, so a language change takes effect.
- Code, comments and README in English.

## Commands

- `npm run dev`: run in development.
- `npm version <new> --no-git-tag-version`: the version lives only in `package.json`.
- `npm test`: interface tests, in `tests/`, in the same folders as `src/`.
- `cargo test` (in `src-tauri`): Rust tests.
- `node scripts/readme/pictures.js [name ...]`: takes the pictures of the README again, with the test copy and made-up content. Do it when a screen in them changes.
- `npm run tauri build -- --no-bundle`: build `src-tauri/target/release/dynamic-island.exe`. It fails while that exe is running: ask me to close it, never kill it.
- `npm run release -- <new>`: test, build, sign and publish a version. Only the user runs it: it asks for the password of the private key.

## How it fits together

- `src-tauri/src/system.rs` polls Windows on one thread and emits `state` only when something changed. The page sends actions back with `control`.
- The scripts in `src/` share one global scope and load in the order of `index.html`, whatever their folder; `boot.js` is last. Each feature adds itself to the tables from `app.js`: `V` (views), `H` (hub tabs), `N` (notices), `A` (actions), `P` (icons).
- Each folder of `src/` is one part of the island: `core/` (what every part uses), `island/` (its place, shape, movement and tabs), `now/` (the first tab), `system/` (devices, sound, network, power), `agents/`, `github/`, `notes/`, `reminders/`, `calendar/` (the month and the events, which are reminders with an end or a notice before they start), `capture/`, `settings/`, `rick/` (the assistant, with folders of its own), `weather/` (the forecast, its cities and the sky behind them), and `everyday/` (small features of one file, such as music).
- A new script goes in the folder of its part and in `index.html`. Its name is unique in all of `src/`, because tests ask for it by name alone. The pages and `style.css` stay in `src/` itself: paths such as `brands/` start from there.
- `src-tauri/src/agent_log/` reads each agent's conversation file into the same `Entry` list; `agent-log.js` builds the session, `agent-card.js` shows it at a glance and `agent-panel.js` in full. A new agent is one more file there.
- `dynamic-island.exe --agent-hook` is the hook of Claude Code, and with `codex` after it, of Codex: it passes the event to the running island through `agent_pipe.rs` and must stay silent and quick when the island is closed.
- `src-tauri/src/hardware/` hears from Windows when a device comes or goes; `device_tree.rs` has the reading shared with `bluetooth.rs`. What a tab reads only while on screen goes in `TAB_SHOWN` (`island-area.js`).
- `src-tauri/src/capture/` takes pictures and videos of the screen. `capture.html` is the dark layer where the area is chosen and `mark.html` the window to draw on a picture: pages of their own, apart from the scripts of `index.html`.
- A redraw replaces the HTML of the view. What has to go on from where it was, such as words, steps and bars, is moved by `redraw-moves.js`, and endless animations keep their place with `keepPace()` (`motion.js`).
- What moves while an agent works is its sign (`agent-signs.js`), beside a logo that stays still. A new agent needs one there.
- Rick, the assistant, is in `src/rick/` (the page) and `src-tauri/src/rick/` (the loop, the closed list of actions, the permissions and one file for each AI). `dynamic-island.exe --rick-ears` is the program that hears the microphone for him, apart from the island, and `--rick-hunch` the one of the quick requests, the small model that answers simple requests before the AI (`hunch/`, on both sides; taught in `scripts/hunch/`). Programs and sites asked for by name open without any AI (`opening-words.js`, `at_once.rs`), through the same permissions. What a tab shows, he should see too: `island-facts.js` and `system-ask.js` read it once for him and for the quick requests. Read `docs/rick.md` before changing it, and keep that document true. The other systems he uses through MCP are in `connections/`, on both sides, and in `docs/rick-conexoes.md`.
- `src-tauri/src/footprint/` measures what the island and Rick take, for the last page of the system tab. A new program started for Rick is noted there with its part (`roles::note`), or it counts as the island itself.
- Logos of apps and sites are official files in `src/brands/`, shown with `brandLogo()`. Never draw one.
- What the user writes is kept with `collection()` (`records.js`), never straight in `localStorage`, so a database can be added later.
- A form filled with what is copied from another window adds itself to `HOLDS_OPEN` (`stays-open.js`), or a click there closes the island in the middle of it.
- Colours in the styles come from the theme (`src/island/themes.js`): `rgb(var(--fg)/.08)` and never `#ffffff14`, `var(--bg)` for the ground, `--accink` for lines and letters in the user's colour, `--acc` with `--on` for what has something written on it, and `var(--good,#4ade80)`, `--warn` or `--bad` for what has a meaning.
- Show notices with `flash()`. It applies the queue, the user's notice settings and quiet hours.

## Rules that are easy to break

- The island never takes keyboard focus, except while a text field or the keyboard shortcut is in use.
- Read a system figure only while something on screen shows it (see `watching`).
- The island is always open, so it must cost next to nothing: no endless CSS animations without `steps()`, no work on a timer when nothing changed, no program started more often than needed. Numbers in @MEMORY.md.
- A permission is answered only through `A.ask` (`ask-guard.js`), which waits for it to settle and to be read whole. `agent-ask.js` must show every field of a request: what is left out would be approved unseen.
- The scripts share one scope: a name declared twice keeps the whole second file from loading. A test looks for it.
- Escape outside text with `esc()` before putting it in HTML: song titles, file names, clipboard.
- Nothing leaves the computer until the user turns that feature on. There are two exceptions, on by default: the weather, with a rounded location, and Rick seeing the window in front (`src-tauri/src/rick/sight/`), which goes to the AI the user turned on, only in a request that needs it. A new service also needs the CSP in `tauri.conf.json` and the Privacy table in the README.
