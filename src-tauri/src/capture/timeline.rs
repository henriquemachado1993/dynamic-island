//! The time of the recording, which stands still while it is paused.

#[derive(Default)]
pub struct Timeline { started: i64, paused_at: Option<i64>, lost: i64 }

impl Timeline {
    pub fn starting(now: i64) -> Self {
        Timeline { started: now, ..Default::default() }
    }

    /// How much was recorded until `now`. Before a pause ended it is negative or old, so nothing of the pause gets in.
    pub fn at(&self, now: i64) -> i64 {
        self.paused_at.unwrap_or(now) - self.started - self.lost
    }

    pub fn is_paused(&self) -> bool {
        self.paused_at.is_some()
    }

    pub fn pause(&mut self, on: bool, now: i64) {
        match (on, self.paused_at) {
            (true, None) => self.paused_at = Some(now),
            (false, Some(since)) => { self.lost += now - since; self.paused_at = None }
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Timeline;

    #[test]
    fn a_pause_does_not_count() {
        let mut time = Timeline::starting(100);
        assert_eq!(time.at(150), 50);
        time.pause(true, 150);
        time.pause(true, 170);
        assert_eq!((time.at(400), time.is_paused()), (50, true));
        time.pause(false, 450);
        assert_eq!((time.at(450), time.at(460)), (50, 60));
        // Something heard during the pause falls before what was already recorded.
        assert!(time.at(300) < 50);
    }
}
