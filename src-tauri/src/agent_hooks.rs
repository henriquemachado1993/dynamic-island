//! Adds the island to the hooks in the user's Claude Code settings, and takes it out again.
//! Everything else in that file is left exactly as it was.

use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};

pub const HOOK_FLAG: &str = "--agent-hook";
/// The only event Claude Code waits for: the others run in the background.
const ASKING: &str = "PermissionRequest";
/// The steps come from the conversation's file, so no process is started for each one.
const EVENTS: [&str; 4] = ["UserPromptSubmit", ASKING, "Stop", "SessionEnd"];
/// Longer than the island waits for an answer, so it is the one that gives up.
const ASK_TIMEOUT_SECONDS: u32 = 130;

fn calls_island(hook: &Value) -> bool {
    hook["command"].as_str().is_some_and(|command| command.contains(HOOK_FLAG))
}

fn is_ours(group: &Value) -> bool {
    group["hooks"].as_array().is_some_and(|hooks| hooks.iter().any(calls_island))
}

/// The user may have put a hook of their own beside the island's. False when nothing is left.
fn keeps_other_hooks(group: &mut Value) -> bool {
    let Some(hooks) = group["hooks"].as_array_mut() else { return true };
    hooks.retain(|hook| !calls_island(hook));
    !hooks.is_empty()
}

fn is_installed(settings: &Value) -> bool {
    settings["hooks"][ASKING].as_array().is_some_and(|groups| groups.iter().any(is_ours))
}

/// The copy of this program that Claude Code calls, if any.
pub fn connected_program() -> Option<PathBuf> {
    let settings = read_settings(&settings_file().ok()?).ok()?;
    let groups = settings["hooks"][ASKING].as_array()?.iter().find(|group| is_ours(group))?["hooks"].as_array()?.clone();
    groups.iter().filter_map(|hook| hook["command"].as_str()).find(|command| command.contains(HOOK_FLAG)).and_then(crate::own_path::program_in)
}

fn without_island(mut settings: Value) -> Value {
    let Some(hooks) = settings.get_mut("hooks").and_then(Value::as_object_mut) else { return settings };
    let touched: Vec<String> = hooks.iter().filter(|(_, g)| g.as_array().is_some_and(|g| g.iter().any(is_ours))).map(|(e, _)| e.clone()).collect();
    for event in touched {
        let groups = hooks[&event].as_array_mut().expect("checked above");
        groups.retain_mut(|group| !is_ours(group) || keeps_other_hooks(group));
        if groups.is_empty() {
            hooks.shift_remove(&event);
        }
    }
    if hooks.is_empty() {
        settings.as_object_mut().expect("has hooks").shift_remove("hooks");
    }
    settings
}

fn with_island(settings: Value, command: &str) -> Result<Value, String> {
    let mut settings = without_island(settings);
    let root = settings.as_object_mut().ok_or("settings.json is not an object")?;
    let hooks = root.entry("hooks").or_insert_with(|| Value::Object(Map::new())).as_object_mut().ok_or("hooks is not an object")?;
    for event in EVENTS {
        let hook = if event == ASKING {
            json!({ "type": "command", "command": command, "timeout": ASK_TIMEOUT_SECONDS })
        } else {
            json!({ "type": "command", "command": command, "async": true, "timeout": 10 })
        };
        let groups = hooks.entry(event).or_insert_with(|| json!([])).as_array_mut().ok_or("an event is not a list")?;
        groups.push(json!({ "hooks": [hook] }));
    }
    Ok(settings)
}

fn settings_file() -> Result<PathBuf, String> {
    let home = std::env::var_os("USERPROFILE").ok_or("no home folder")?;
    Ok(PathBuf::from(home).join(".claude").join("settings.json"))
}

fn read_settings(file: &Path) -> Result<Value, String> {
    match std::fs::read_to_string(file) {
        Ok(text) => serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(e) => Err(e.to_string()),
    }
}

/// Writes beside the file and swaps it in, so a crash never leaves half a file. The first original is kept.
fn write_settings(file: &Path, settings: &Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())? + "\n";
    let save = || -> std::io::Result<()> {
        std::fs::create_dir_all(file.parent().expect("file in a folder"))?;
        let original = file.with_file_name("settings.json.before-ilha");
        if file.exists() && !original.exists() {
            std::fs::copy(file, original)?;
        }
        let draft = file.with_file_name("settings.json.ilha-draft");
        std::fs::write(&draft, text)?;
        std::fs::rename(draft, file)
    };
    save().map_err(|e| e.to_string())
}

/// Without `set` it only tells whether the island is connected.
#[tauri::command(async)]
pub fn agent_hooks(set: Option<bool>) -> Result<bool, String> {
    let file = settings_file()?;
    let settings = read_settings(&file)?;
    let Some(on) = set else { return Ok(is_installed(&settings)) };
    let changed = if on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
        with_island(settings, &format!("\"{exe}\" {HOOK_FLAG}"))?
    } else {
        without_island(settings)
    };
    write_settings(&file, &changed)?;
    Ok(on)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mine() -> Value {
        json!({ "theme": "dark", "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "beep" }] }], "PreCompact": [] }, "model": "x" })
    }

    #[test]
    fn connecting_keeps_other_hooks_and_disconnecting_restores_the_file() {
        let connected = with_island(mine(), "ilha --agent-hook").unwrap();
        assert!(is_installed(&connected));
        assert_eq!(connected["hooks"]["Stop"][0], mine()["hooks"]["Stop"][0]);
        assert_eq!(connected["hooks"]["Stop"].as_array().unwrap().len(), 2);
        let restored = without_island(connected);
        assert_eq!(serde_json::to_string(&restored).unwrap(), serde_json::to_string(&mine()).unwrap());
    }

    #[test]
    fn connecting_twice_adds_it_once() {
        let twice = with_island(with_island(json!({}), "old --agent-hook").unwrap(), "new --agent-hook").unwrap();
        assert_eq!(twice["hooks"][ASKING].as_array().unwrap().len(), 1);
        assert_eq!(twice["hooks"][ASKING][0]["hooks"][0]["command"], "new --agent-hook");
        assert_eq!(without_island(twice), json!({}));
    }

    #[test]
    fn a_hook_of_the_user_beside_the_islands_stays() {
        let group = |hooks: Value| json!({ "hooks": { "Stop": [{ "matcher": "x", "hooks": hooks }] } });
        let shared = group(json!([{ "command": "beep" }, { "command": "ilha --agent-hook" }]));
        assert_eq!(without_island(shared), group(json!([{ "command": "beep" }])));
    }

    #[test]
    fn a_file_with_another_shape_is_refused() {
        assert!(with_island(json!([]), "x").is_err());
        assert!(with_island(json!({ "hooks": { "Stop": 1 } }), "x").is_err());
    }
}
