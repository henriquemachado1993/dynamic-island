//! Faster or slower speech in the same tone, for every voice alike: small pieces are laid closer together or further
//! apart, each where it continues the one before best.

/// Seconds of each piece, and how far around its place the best fit is looked for.
const PIECE: f32 = 0.015;
const AROUND: f32 = 0.006;
/// Looking at one in some samples finds the same place, for much less work.
const SKIPS: usize = 4;

pub struct Stretch { speed: f32, piece: usize, around: usize, waiting: Vec<f32>, at: f32, tail: Vec<f32> }

impl Stretch {
    pub fn new(rate: u32, speed: f32) -> Self {
        let samples = |seconds: f32| (rate as f32 * seconds) as usize;
        Stretch { speed, piece: samples(PIECE), around: samples(AROUND), waiting: vec![], at: 0.0, tail: vec![0.0; samples(PIECE)] }
    }

    fn best_place(&self) -> usize {
        let middle = self.at as usize;
        let fit = |from: usize| self.tail.iter().zip(&self.waiting[from..]).step_by(SKIPS).map(|(one, other)| one * other).sum::<f32>();
        let places = (middle.saturating_sub(self.around)..=middle + self.around).step_by(SKIPS);
        places.map(|from| (fit(from), from)).max_by(|one, other| one.0.total_cmp(&other.0)).map_or(middle, |(_, from)| from)
    }

    /// Returns what is ready to be heard.
    pub fn take(&mut self, sound: &[f32]) -> Vec<f32> {
        if self.speed == 1.0 { return sound.to_vec() }
        self.waiting.extend_from_slice(sound);
        let mut ready = vec![];
        while self.at as usize + self.around + 2 * self.piece <= self.waiting.len() {
            let from = self.best_place();
            let share = |at: usize| at as f32 / self.piece as f32;
            ready.extend(self.tail.iter().zip(&self.waiting[from..]).enumerate().map(|(at, (old, new))| old * (1.0 - share(at)) + new * share(at)));
            self.tail = self.waiting[from + self.piece..from + 2 * self.piece].to_vec();
            self.at += self.piece as f32 * self.speed;
        }
        let used = (self.at as usize).saturating_sub(self.around).min(self.waiting.len());
        self.waiting.drain(..used);
        self.at -= used as f32;
        ready
    }

    /// The last words, which were waiting for what came after them.
    pub fn end(&mut self) -> Vec<f32> {
        let silence = vec![0.0; self.around + 2 * self.piece];
        if self.speed == 1.0 { vec![] } else { self.take(&silence) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 24_000;
    fn tone() -> Vec<f32> { (0..RATE * 2).map(|at| (at as f32 * std::f32::consts::TAU * 200.0 / RATE as f32).sin()).collect() }
    fn stretched(speed: f32) -> Vec<f32> {
        let mut stretch = Stretch::new(RATE, speed);
        let mut heard: Vec<_> = tone().chunks(700).flat_map(|piece| stretch.take(piece)).collect();
        heard.extend(stretch.end());
        heard
    }

    #[test]
    fn it_takes_less_or_more_time_in_the_same_tone() {
        for speed in [0.85, 1.2] {
            let heard = stretched(speed);
            let seconds = heard.len() as f32 / RATE as f32;
            assert!((seconds - 2.0 / speed).abs() < 0.05, "{speed}: {seconds} s");
            let turns = heard.windows(2).filter(|pair| pair[0] < 0.0 && pair[1] >= 0.0).count() as f32 / seconds;
            assert!((turns - 200.0).abs() < 6.0, "{speed}: {turns} Hz");
        }
    }

    #[test]
    fn the_usual_speed_changes_nothing() { assert_eq!(stretched(1.0), tone()) }
}
