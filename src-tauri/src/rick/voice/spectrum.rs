//! The picture of the last 8 seconds of sound, as the model of `sentence_end.rs` was taught to read it. These are the
//! same sums as the feature extractor of Whisper: any other would give answers that mean nothing.

use super::engine::RATE;
use std::f32::consts::TAU;

pub const BANDS: usize = 80;
pub const MOMENTS: usize = 800;
const SAMPLES: usize = 8 * RATE as usize;
const WINDOW: usize = 400;
const STEP: usize = 160;
const TONES: usize = WINDOW / 2 + 1;
const QUIETEST: f32 = 1e-10;
/// 8000 Hz, the highest tone there is at this rate.
const HIGHEST_MEL: f32 = 45.245_64;

type Tones = [f32; TONES];
pub struct Spectrum { weights: Vec<f32>, cosines: Vec<Tones>, sines: Vec<Tones>, bands: Vec<Tones> }

/// The scale of Slaney: even up to 1000 Hz, and in larger and larger steps above it.
fn hertz(mel: f32) -> f32 {
    if mel < 15.0 { mel * 200.0 / 3.0 } else { 1000.0 * (6.4_f32.ln() / 27.0 * (mel - 15.0)).exp() }
}
fn band(edges: &[f32]) -> Tones {
    std::array::from_fn(|tone| {
        let hertz = tone as f32 * RATE as f32 / WINDOW as f32;
        let (rising, falling) = ((hertz - edges[0]) / (edges[1] - edges[0]), (edges[2] - hertz) / (edges[2] - edges[1]));
        rising.min(falling).max(0.0) * 2.0 / (edges[2] - edges[0])
    })
}
/// The end of the sound at the end of the 8 seconds, with nothing before it, all at the same strength.
fn evened(sound: &[f32]) -> Vec<f32> {
    let last = &sound[sound.len().saturating_sub(SAMPLES)..];
    let mut whole = vec![0.0; SAMPLES - last.len()];
    whole.extend_from_slice(last);
    let mean = whole.iter().sum::<f32>() / SAMPLES as f32;
    let spread = (whole.iter().map(|sample| (sample - mean).powi(2)).sum::<f32>() / SAMPLES as f32 + 1e-7).sqrt();
    whole.iter_mut().for_each(|sample| *sample = (*sample - mean) / spread);
    whole
}
/// Each end goes on as in a mirror, so the first and the last moments have a whole window too.
fn mirrored(sound: &[f32]) -> Vec<f32> {
    let half = WINDOW / 2;
    let (before, after) = (sound[1..=half].iter().rev(), sound[sound.len() - half - 1..sound.len() - 1].iter().rev());
    before.chain(sound).chain(after).copied().collect()
}

impl Spectrum {
    pub fn new() -> Self {
        let edges: Vec<f32> = (0..BANDS + 2).map(|at| hertz(HIGHEST_MEL * at as f32 / (BANDS + 1) as f32)).collect();
        let waves = |shape: fn(f32) -> f32| (0..WINDOW).map(|at| std::array::from_fn(|tone| shape(TAU * (at * tone % WINDOW) as f32 / WINDOW as f32))).collect();
        Spectrum {
            weights: (0..WINDOW).map(|at| 0.5 - 0.5 * (TAU * at as f32 / WINDOW as f32).cos()).collect(),
            cosines: waves(f32::cos), sines: waves(f32::sin),
            bands: edges.windows(3).map(band).collect(),
        }
    }

    fn strength_of_tones(&self, piece: &[f32]) -> Tones {
        let (mut even, mut odd) = ([0.0; TONES], [0.0; TONES]);
        for (at, sample) in piece.iter().zip(&self.weights).map(|(sample, weight)| sample * weight).enumerate() {
            for (sum, wave) in even.iter_mut().zip(&self.cosines[at]) { *sum += sample * wave }
            for (sum, wave) in odd.iter_mut().zip(&self.sines[at]) { *sum += sample * wave }
        }
        std::array::from_fn(|tone| even[tone] * even[tone] + odd[tone] * odd[tone])
    }
    fn strength_of_bands(&self, piece: &[f32]) -> [f32; BANDS] {
        let tones = self.strength_of_tones(piece);
        std::array::from_fn(|at| self.bands[at].iter().zip(&tones).map(|(share, tone)| share * tone).sum::<f32>().max(QUIETEST).log10())
    }

    /// One row for each band, from the oldest moment to the newest.
    pub fn of(&self, sound: &[f32]) -> Vec<f32> {
        let sound = mirrored(&evened(sound));
        let mut nothing = None;
        let moments: Vec<_> = sound.windows(WINDOW).step_by(STEP).take(MOMENTS).map(|piece| {
            // Before a short sentence there are seconds of nothing, which are always the same.
            if piece.iter().all(|sample| *sample == piece[0]) { *nothing.get_or_insert_with(|| self.strength_of_bands(piece)) } else { self.strength_of_bands(piece) }
        }).collect();
        let faintest = moments.iter().flatten().fold(f32::MIN, |most, one| most.max(*one)) - 8.0;
        (0..BANDS).flat_map(|band| moments.iter().map(move |moment| (moment[band].max(faintest) + 4.0) / 4.0)).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pure_tone_shows_in_its_band_at_the_end() {
        let tone: Vec<f32> = (0..RATE).map(|at| 0.3 * (TAU * 1000.0 * at as f32 / RATE as f32).sin()).collect();
        let picture = Spectrum::new().of(&tone);
        assert_eq!(picture.len(), BANDS * MOMENTS);
        let strongest = |moment: usize| (0..BANDS).max_by(|one, other| picture[one * MOMENTS + moment].total_cmp(&picture[other * MOMENTS + moment])).unwrap();
        // 1000 Hz is mel 15, and each band is 45.2 / 81 wide.
        assert!((25..=26).contains(&strongest(750)), "{}", strongest(750));
        assert!(picture[26 * MOMENTS + 750] > picture[26 * MOMENTS + 300] + 1.0, "nothing was said before");
    }

    #[test]
    fn only_the_last_seconds_count() {
        let mut long = vec![0.5; SAMPLES];
        let end: Vec<f32> = (0..SAMPLES).map(|at| (at as f32 * 0.1).sin()).collect();
        long.extend(&end);
        assert_eq!(evened(&long), evened(&end));
        assert_eq!(Spectrum::new().of(&[]).len(), BANDS * MOMENTS);
    }
}
