//! What can still be taken back. Kept only while the island is open, because it holds where things were a moment ago.

use super::Undo;
use std::collections::VecDeque;
use std::sync::Mutex;

const MOST_KEPT: usize = 30;

#[derive(Default)]
pub struct Undos { kept: Mutex<(u64, VecDeque<(u64, Undo)>)> }

impl Undos {
    /// Returns the number the page asks it back with.
    pub fn keep(&self, undo: Undo) -> u64 {
        let mut kept = self.kept.lock().unwrap();
        kept.0 += 1;
        let number = kept.0;
        kept.1.push_back((number, undo));
        if kept.1.len() > MOST_KEPT { kept.1.pop_front(); }
        number
    }
    /// Each one is good for one time.
    pub fn take_back(&self, number: u64) -> Result<(), String> {
        let undo = {
            let mut kept = self.kept.lock().unwrap();
            let at = kept.1.iter().position(|(one, _)| *one == number).ok_or("it is too old to be undone")?;
            kept.1.remove(at).ok_or("it is too old to be undone")?.1
        };
        undo()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_undo_works_once_and_old_ones_go_away() {
        let undos = Undos::default();
        let first = undos.keep(Box::new(|| Ok(())));
        assert!(undos.take_back(first).is_ok());
        assert!(undos.take_back(first).is_err());
        let old = undos.keep(Box::new(|| Ok(())));
        for _ in 0..MOST_KEPT { undos.keep(Box::new(|| Ok(()))); }
        assert!(undos.take_back(old).is_err());
    }
}
