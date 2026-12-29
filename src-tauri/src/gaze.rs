//! Where the mouse is, for the eyes of Rick, and only while they are on and it is close to the island. The place never leaves
//! the island. It is told by the loop that already follows the mouse (`main.rs`), so nothing new is measured.

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, WebviewWindow};

static HAS_EYES: AtomicBool = AtomicBool::new(false);
/// Less than how far from the island that loop is quick.
pub const SEES_WITHIN: f64 = 180.0;
/// Smaller moves would not be seen in eyes this small.
const LEAST_MOVE: f64 = 4.0;

#[tauri::command]
pub fn rick_gaze(on: bool) { HAS_EYES.store(on, Ordering::Relaxed) }

#[derive(Default)]
pub struct Gaze { told: Option<(f64, f64)> }
impl Gaze {
    /// What the page has to hear: a new place, or that there is none any more.
    fn news(&mut self, is_near: bool, x: f64, y: f64) -> Option<Option<(f64, f64)>> {
        let is_same = match self.told { Some((old_x, old_y)) => is_near && (old_x - x).abs() < LEAST_MOVE && (old_y - y).abs() < LEAST_MOVE, None => !is_near };
        if is_same { return None }
        self.told = is_near.then_some((x, y));
        Some(self.told)
    }
    pub fn look(&mut self, window: &WebviewWindow, is_near: bool, x: f64, y: f64) {
        if let Some(place) = self.news(is_near && HAS_EYES.load(Ordering::Relaxed), x, y) { let _ = window.emit("gaze", place); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_hears_only_of_a_mouse_that_is_close_and_moved() {
        let mut gaze = Gaze::default();
        assert_eq!(gaze.news(false, 900.0, 900.0), None);
        assert_eq!(gaze.news(true, 10.0, 10.0), Some(Some((10.0, 10.0))));
        assert_eq!(gaze.news(true, 12.0, 11.0), None);
        assert_eq!(gaze.news(true, 20.0, 11.0), Some(Some((20.0, 11.0))));
        assert_eq!(gaze.news(false, 900.0, 900.0), Some(None));
        assert_eq!(gaze.news(false, 950.0, 900.0), None);
    }
}
