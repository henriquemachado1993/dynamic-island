//! Joins what the computer plays with the microphone, each sound in its own moment, and silence where there is none.

use super::encoder::{SECOND, SOUND_RATE};
use std::collections::VecDeque;

/// Closer than this to where the last one ended, a piece simply continues: clocks are never exact, and a gap would click.
const SAME_PLACE: i64 = SOUND_RATE as i64 / 25;
/// Nothing is kept further ahead than this.
const FURTHEST: u64 = SOUND_RATE as u64 * 2;
pub const SOURCES: usize = 2;

#[derive(Default)]
pub struct Mixdown {
    /// How many were already taken, which is also the place of the first in `waiting`.
    pub taken: u64,
    waiting: VecDeque<[f32; 2]>,
    ends: [Option<i64>; SOURCES],
}

impl Mixdown {
    /// `at` is when it was heard; `samples` go left, right, left, right.
    pub fn add(&mut self, source: usize, at: i64, samples: &[f32]) {
        let heard = at * SOUND_RATE as i64 / SECOND;
        let start = self.ends[source].filter(|end| (end - heard).abs() < SAME_PLACE).unwrap_or(heard);
        self.ends[source] = Some(start + samples.len() as i64 / 2);
        for (i, sample) in samples.chunks_exact(2).enumerate() {
            let place = start + i as i64 - self.taken as i64;
            if place < 0 || place as u64 > FURTHEST {
                continue;
            }
            if self.waiting.len() <= place as usize {
                self.waiting.resize(place as usize + 1, [0.0; 2]);
            }
            let mixed = &mut self.waiting[place as usize];
            mixed[0] += sample[0];
            mixed[1] += sample[1];
        }
    }

    /// Everything until `time`, with the place where it begins.
    pub fn take(&mut self, time: i64) -> (u64, Vec<i16>) {
        let first = self.taken;
        let count = (time.max(0) as u64 * SOUND_RATE as u64 / SECOND as u64).saturating_sub(first);
        let level = |sample: f32| (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
        let out = (0..count).flat_map(|_| self.waiting.pop_front().unwrap_or_default().map(level)).collect();
        self.taken += count;
        (first, out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(frame: i64) -> i64 {
        // Rounded up, so it is not taken for the sample before.
        (frame * SECOND + SOUND_RATE as i64 - 1) / SOUND_RATE as i64
    }
    const LATE: i64 = 24_000;

    #[test]
    fn silence_fills_what_was_not_heard() {
        let mut mix = Mixdown::default();
        mix.add(0, at(LATE), &[0.5, -0.5]);
        let (first, out) = mix.take(at(LATE + 2));
        assert_eq!((first, out.len()), (0, (LATE as usize + 2) * 2));
        assert_eq!((out[0], out[LATE as usize * 2], out[LATE as usize * 2 + 1], *out.last().unwrap()), (0, 16383, -16383, 0));
        assert_eq!(mix.take(at(LATE + 3)).0, LATE as u64 + 2);
    }

    #[test]
    fn two_sources_add_up_without_breaking() {
        let mut mix = Mixdown::default();
        mix.add(0, 0, &[0.8, 0.8]);
        mix.add(1, 0, &[0.8, 0.1]);
        assert_eq!(mix.take(at(1)).1, [32767, 29490]);
    }

    #[test]
    fn a_piece_a_little_early_or_late_continues_the_one_before() {
        let mut mix = Mixdown::default();
        mix.add(0, 0, &[0.5; 4]);
        mix.add(0, at(7), &[0.5; 4]);
        assert_eq!(mix.take(at(5)).1, [[16383; 8].as_slice(), &[0, 0]].concat());
    }

    #[test]
    fn what_was_heard_before_the_place_taken_is_left_out() {
        let mut mix = Mixdown::default();
        mix.take(at(LATE));
        mix.add(0, at(10), &[1.0, 1.0]);
        assert_eq!(mix.take(at(LATE + 1)).1, [0, 0]);
    }
}
