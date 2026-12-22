# Ilha

Dynamic Island for Windows: Tauri 2, Rust, and plain HTML/CSS/JS with no bundler or framework.

## Git

- Do not create new branches unless I ask you to.
- Commit messages in English, in Conventional Commits format (`feat:`, `fix:`, `docs:`).
- PR descriptions should be concise and informative, without excessively long texts.

## Code

- Use clean code.
- Small files and functions. Put a new feature in its own file instead of growing `src/app.js` or `src-tauri/src/system.rs`.
- Unique, easy-to-search names — no "handler," "data," or "manager".
- Every bug fix gets a test, except for database migrations.
- Interface text in Brazilian Portuguese; code, comments and README in English.

## Commands

- `npm run dev`: run in development.
- `cargo test` (in `src-tauri`): Rust tests. The interface has no test setup yet.
- `npm run tauri build -- --no-bundle`: build `src-tauri/target/release/ilha.exe`. It fails while that exe is running: ask me to close it, never kill it.

## How it fits together

- `src-tauri/src/system.rs` polls Windows on one thread and emits `state` only when something changed. The page sends actions back with `control`.
- The scripts in `src/` share one global scope and load in the order of `index.html`; `boot.js` is last. Each feature adds itself to the tables from `app.js`: `V` (views), `H` (hub tabs), `N` (notices), `A` (actions), `P` (icons).
- Show notices with `flash()`. It applies the queue, the user's notice settings and quiet hours.

## Rules that are easy to break

- The island never takes keyboard focus, except while a text field or the keyboard shortcut is in use.
- Read a system figure only while something on screen shows it (see `watching`).
- Escape outside text with `esc()` before putting it in HTML: song titles, file names, clipboard.
- Nothing leaves the computer until the user turns that feature on. A new service also needs the CSP in `tauri.conf.json` and the Privacy table in the README.
