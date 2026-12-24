//! Someone who pauses to think and goes on speaks to an AI that already began. What was added reaches it before
//! anything is done, in the same conversation, and nothing is done while the person still speaks.

use std::sync::Mutex;
use std::time::{Duration, Instant};

const LOOKS_EVERY: Duration = Duration::from_millis(30);
/// If the end of the speech never comes, the request goes on without it.
const WAITS_FOR_VOICE: Duration = Duration::from_secs(20);

#[derive(Default)]
struct Added { is_open: bool, speaks_since: Option<Instant>, words: Vec<String> }
#[derive(Default)]
pub struct Joining(Mutex<Added>);

impl Joining {
    /// A request begins, and can be added to until it ends.
    pub fn open(&self) { *self.0.lock().unwrap() = Added { is_open: true, ..Added::default() } }
    /// It ended. Returns what came too late to be part of it.
    pub fn close(&self) -> String { std::mem::take(&mut *self.0.lock().unwrap()).words.join(" ") }

    pub fn speaks(&self) {
        let mut added = self.0.lock().unwrap();
        if added.is_open { added.speaks_since = Some(Instant::now()) }
    }
    /// `words` is empty when it was only a noise. Says whether there was a request to add them to.
    pub fn add(&self, words: &str) -> bool {
        let mut added = self.0.lock().unwrap();
        added.speaks_since = None;
        if added.is_open && !words.is_empty() { added.words.push(words.into()) }
        added.is_open
    }

    /// Waits for who is still speaking, and returns what was added.
    pub fn take(&self, is_stopped: impl Fn() -> bool) -> Option<String> {
        loop {
            {
                let mut added = self.0.lock().unwrap();
                if is_stopped() || added.speaks_since.is_none_or(|since| since.elapsed() > WAITS_FOR_VOICE) {
                    let words = std::mem::take(&mut added.words).join(" ");
                    return (!words.is_empty()).then_some(words);
                }
            }
            std::thread::sleep(LOOKS_EVERY);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn who_still_speaks_is_waited_for() {
        let joining = Joining::default();
        joining.open();
        joining.speaks();
        std::thread::scope(|scope| {
            let taken = scope.spawn(|| joining.take(|| false));
            std::thread::sleep(Duration::from_millis(60));
            assert!(!taken.is_finished());
            assert!(joining.add("and lower the volume"));
            assert_eq!(taken.join().unwrap().as_deref(), Some("and lower the volume"));
        });
        assert_eq!(joining.take(|| false), None);
    }

    #[test]
    fn a_noise_adds_nothing_and_a_stop_does_not_wait() {
        let joining = Joining::default();
        joining.open();
        joining.speaks();
        assert_eq!(joining.take(|| true), None);
        joining.add("");
        assert_eq!(joining.take(|| false), None);
    }

    #[test]
    fn what_comes_too_late_is_given_back_and_never_lost() {
        let joining = Joining::default();
        assert!(!joining.add("before any request"));
        joining.open();
        joining.add("too late");
        assert_eq!(joining.close(), "too late");
        assert!(!joining.add("after it"));
        joining.open();
        assert_eq!(joining.close(), "");
    }
}
