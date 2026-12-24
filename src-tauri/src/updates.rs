//! Newer versions of the island, from its releases on GitHub. Nothing is asked until the page says so, and
//! only an installer signed with the project's own key is ever run (`plugins.updater.pubkey` in tauri.conf.json).

use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const ANSWER_LIMIT: Duration = Duration::from_secs(30);
/// A slow connection still gets there; a dead one does not wait forever.
const DOWNLOAD_LIMIT: Duration = Duration::from_secs(15 * 60);

/// The version found last, waiting for the user to ask for it.
#[derive(Default)]
pub struct Found(Mutex<Option<Update>>);

/// `news` is what changed in the last versions, as the release wrote it. Null in one that says nothing.
#[derive(serde::Serialize)]
pub struct NewVersion { version: String, news: serde_json::Value }

/// The installer leaves its own uninstaller beside the program. Any other copy, such as the one being
/// developed, has nothing to replace.
fn is_installed_copy(program: &Path) -> bool {
    program.with_file_name("uninstall.exe").is_file()
}

#[tauri::command]
pub fn can_update() -> bool {
    std::env::current_exe().is_ok_and(|program| is_installed_copy(&program))
}

/// The newer version's number, if there is one.
#[tauri::command]
pub async fn look_for_update(app: AppHandle, found: State<'_, Found>) -> Result<Option<NewVersion>, String> {
    let leaving = app.clone();
    // The plugin ends the program without the usual goodbye.
    let updater = app.updater_builder().timeout(ANSWER_LIMIT).on_before_exit(move || { crate::capture::commands::leave(&leaving); crate::power::leave(&leaving); crate::rick::leave(&leaving) }).build();
    let update = updater.map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    let version = update.as_ref().map(|update| NewVersion { version: update.version.clone(), news: update.raw_json["news"].clone() });
    *found.0.lock().unwrap() = update;
    Ok(version)
}

fn percent(received: u64, total: u64) -> u64 {
    if total == 0 { 0 } else { (received * 100 / total).min(100) }
}

/// Downloads what was found, checks its signature and runs it. When it works, the island closes here and the
/// installer opens the new one.
#[tauri::command]
pub async fn install_update(app: AppHandle, found: State<'_, Found>) -> Result<(), String> {
    let mut update = found.0.lock().unwrap().clone().ok_or("nothing to install")?;
    update.timeout = Some(DOWNLOAD_LIMIT);
    let (mut received, mut told) = (0, 0);
    let progress = |piece: usize, total: Option<u64>| {
        received += piece as u64;
        let now = percent(received, total.unwrap_or(0));
        if now != told {
            told = now;
            let _ = app.emit("update_progress", now);
        }
    };
    update.download_and_install(progress, || {}).await.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_copy_put_there_by_the_installer_is_replaced() {
        let folder = std::env::temp_dir().join(format!("island-updates-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let program = folder.join("dynamic-island.exe");
        assert!(!is_installed_copy(&program));
        std::fs::write(folder.join("uninstall.exe"), "").unwrap();
        assert!(is_installed_copy(&program));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn progress_never_goes_past_the_end() {
        assert_eq!((percent(0, 0), percent(50, 200), percent(300, 200)), (0, 25, 100));
    }
}
