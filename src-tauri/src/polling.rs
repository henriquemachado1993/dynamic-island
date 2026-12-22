//! Reading something from outside again and again, but only while the page wants it.

use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::time::Duration;

/// The newest wish: while nobody wants a reading it waits, and otherwise at most `pause`. None ends it.
fn next_wish(wishes: &Receiver<bool>, wanted: bool, pause: Duration) -> Option<bool> {
    let first = if wanted {
        match wishes.recv_timeout(pause) {
            Err(RecvTimeoutError::Disconnected) => return None,
            wish => wish.unwrap_or(true),
        }
    } else {
        wishes.recv().ok()?
    };
    Some(wishes.try_iter().last().unwrap_or(first))
}

/// Sending true reads at once and then every `pause`; false stops.
pub fn start(pause: Duration, read: impl Fn() + Send + 'static) -> Sender<bool> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut wanted = false;
        while let Some(wish) = next_wish(&rx, wanted, pause) {
            wanted = wish;
            if wanted {
                read();
            }
        }
    });
    tx
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_wish_counts_and_nothing_is_read_unasked() {
        let (tx, rx) = mpsc::channel();
        let long = Duration::from_secs(60);
        [true, false].into_iter().for_each(|wish| tx.send(wish).unwrap());
        assert_eq!(next_wish(&rx, false, long), Some(false));
        assert_eq!(next_wish(&rx, true, Duration::ZERO), Some(true));
        drop(tx);
        assert_eq!((next_wish(&rx, false, long), next_wish(&rx, true, long)), (None, None));
    }
}
