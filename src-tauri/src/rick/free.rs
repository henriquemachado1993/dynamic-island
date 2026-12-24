//! The mode without questions: for how long the user turned it on. The page asks for it apart from any request, and the
//! time is kept here, never there. A short one ends with the island. A day, or no end, goes on after it opens again, or
//! the first restart of the computer would turn it off.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

/// The only times there are, so that nothing else can be asked for.
#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
pub enum Lasts {
    #[serde(rename = "15m")] Quarter,
    #[serde(rename = "30m")] HalfHour,
    #[serde(rename = "1h")] Hour,
    #[serde(rename = "1d")] Day,
    #[serde(rename = "always")] Always,
}
impl Lasts {
    /// None has no end.
    fn time(self) -> Option<Duration> {
        let minutes = match self { Lasts::Quarter => 15, Lasts::HalfHour => 30, Lasts::Hour => 60, Lasts::Day => 24 * 60, Lasts::Always => return None };
        Some(Duration::from_secs(minutes * 60))
    }
    fn outlives_the_island(self) -> bool { matches!(self, Lasts::Day | Lasts::Always) }
}

/// The clock of the computer, because the time asleep or closed counts too.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
struct Turned { on_at: SystemTime, until: Option<SystemTime> }
impl Turned {
    /// Set back to before it was turned on, the clock says nothing about how long is left.
    fn is_on(&self, now: SystemTime) -> bool { now >= self.on_at && self.until.is_none_or(|until| now < until) }
}

/// `seconds` is null when it has no end.
#[derive(Serialize, Debug, PartialEq)]
pub struct Left { is_on: bool, seconds: Option<u64> }

#[derive(Default)]
pub struct Free { turned: Mutex<Option<Turned>>, file: Mutex<Option<PathBuf>> }

fn read(file: &Path) -> Option<Turned> { serde_json::from_slice(&std::fs::read(file).ok()?).ok() }

impl Free {
    /// What was left on before the island closed.
    pub fn restore(&self, file: PathBuf) {
        *self.turned.lock().unwrap() = read(&file).filter(|turned| turned.is_on(SystemTime::now()));
        *self.file.lock().unwrap() = Some(file);
    }
    fn keep(&self, turned: Option<Turned>) {
        let Some(file) = &*self.file.lock().unwrap() else { return };
        let done = match turned { Some(turned) => serde_json::to_vec(&turned).map_err(std::io::Error::from).and_then(|text| std::fs::write(file, text)), None if file.exists() => std::fs::remove_file(file), None => Ok(()) };
        if let Err(error) = done { crate::problem_log::note("rick free", || error.to_string()) }
    }
    pub fn turn_on(&self, lasts: Lasts) {
        let on_at = SystemTime::now();
        let turned = Turned { on_at, until: lasts.time().map(|time| on_at + time) };
        *self.turned.lock().unwrap() = Some(turned);
        self.keep(lasts.outlives_the_island().then_some(turned));
    }
    pub fn turn_off(&self) {
        *self.turned.lock().unwrap() = None;
        self.keep(None);
    }
    pub fn is_on(&self) -> bool { self.left().is_on }
    pub fn left(&self) -> Left {
        let now = SystemTime::now();
        let turned = self.turned.lock().unwrap().filter(|turned| turned.is_on(now));
        Left { is_on: turned.is_some(), seconds: turned.and_then(|turned| turned.until).map(|until| until.duration_since(now).unwrap_or_default().as_secs()) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINUTE: Duration = Duration::from_secs(60);

    #[test]
    fn it_ends_by_itself_unless_it_has_no_end() {
        let now = SystemTime::now();
        let hour = Turned { on_at: now, until: Some(now + 60 * MINUTE) };
        assert!(hour.is_on(now) && hour.is_on(now + 59 * MINUTE));
        assert!(!hour.is_on(now + 60 * MINUTE) && !hour.is_on(now - MINUTE));
        assert!(Turned { on_at: now, until: None }.is_on(now + 999_999 * MINUTE));
    }

    #[test]
    fn only_the_times_of_the_list_are_taken() {
        let minutes = |text: &str| serde_json::from_str::<Lasts>(text).unwrap().time().map(|time| time.as_secs() / 60);
        assert_eq!(["\"15m\"", "\"30m\"", "\"1h\"", "\"1d\"", "\"always\""].map(minutes), [Some(15), Some(30), Some(60), Some(1440), None]);
        for text in ["\"2d\"", "true", "900", "\"\""] { assert!(serde_json::from_str::<Lasts>(text).is_err(), "{text}") }
    }

    #[test]
    fn a_day_goes_on_after_the_island_opens_again_and_an_hour_does_not() {
        let file = std::env::temp_dir().join(format!("rick-free-{}.json", std::process::id()));
        let opened_again = || { let free = Free::default(); free.restore(file.clone()); free };
        let free = opened_again();
        assert_eq!(free.left(), Left { is_on: false, seconds: None });
        for (lasts, stays) in [(Lasts::Day, true), (Lasts::Hour, false), (Lasts::Always, true)] {
            free.turn_on(lasts);
            assert!(free.is_on());
            assert_eq!(opened_again().is_on(), stays, "{lasts:?}");
        }
        assert_eq!(opened_again().left(), Left { is_on: true, seconds: None });
        free.turn_off();
        assert!(!opened_again().is_on() && !file.exists());
        std::fs::write(&file, "broken").unwrap();
        assert!(!opened_again().is_on());
        std::fs::remove_file(&file).unwrap();
    }
}
