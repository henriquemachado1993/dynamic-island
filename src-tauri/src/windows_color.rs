//! The colour the user chose in the settings of Windows. Windows says when it changes, so nothing is polled.

use std::sync::OnceLock;
use tauri::{AppHandle, Emitter};
use windows::core::Result;
use windows::Foundation::TypedEventHandler;
use windows::UI::ViewManagement::{UIColorType, UISettings};

/// The news stop coming once this is dropped.
static SETTINGS: OnceLock<UISettings> = OnceLock::new();

fn as_code(red: u8, green: u8, blue: u8) -> String {
    format!("#{red:02x}{green:02x}{blue:02x}")
}

fn read(settings: &UISettings) -> Result<String> {
    let color = settings.GetColorValue(UIColorType::Accent)?;
    Ok(as_code(color.R, color.G, color.B))
}

fn listen(app: AppHandle) -> Result<()> {
    let settings = UISettings::new()?;
    settings.ColorValuesChanged(&TypedEventHandler::new(move |changed: windows::core::Ref<UISettings>, _| {
        if let Ok(color) = changed.ok().and_then(read) {
            let _ = app.emit("windows_color", color);
        }
        Ok(())
    }))?;
    let _ = SETTINGS.set(settings);
    Ok(())
}

/// Without it the page still has the colour from when it opened.
pub fn start(app: AppHandle) {
    if let Err(error) = listen(app) {
        eprintln!("colour of Windows: {error}");
    }
}

#[tauri::command(async)]
pub fn windows_color() -> Option<String> {
    read(&UISettings::new().ok()?).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_colour_is_told_as_the_page_writes_it() {
        assert_eq!(as_code(0, 120, 215), "#0078d7");
    }

    #[test]
    fn windows_tells_its_colour() {
        assert_eq!(windows_color().expect("a colour").len(), 7);
    }
}
