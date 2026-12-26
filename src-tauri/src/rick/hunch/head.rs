//! From the meaning of a text, as many numbers, to one of the intents and how sure that is.

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone, PartialEq)]
pub struct Guess { pub intent: String, pub score: f32, pub is_sure: bool }

/// `score` and `margin` are the line of certainty: how likely it has to be, and by how much more than the second one.
#[derive(serde::Deserialize)]
struct Shape { names: Vec<String>, size: usize, scale: f32, score: f32, margin: f32 }
/// `weights`: for each intent, one number for each of the meaning and one more to begin with.
pub struct Head { shape: Shape, weights: Vec<f32> }

impl Head {
    /// The first line tells its shape, and the rest are the numbers.
    pub fn read(file: &[u8]) -> Option<Self> {
        let end = file.iter().position(|byte| *byte == b'\n')?;
        let shape: Shape = serde_json::from_slice(&file[..end]).ok()?;
        let weights: Vec<f32> = file[end + 1..].chunks_exact(4).map(|four| f32::from_le_bytes([four[0], four[1], four[2], four[3]])).collect();
        (weights.len() == shape.names.len() * (shape.size + 1) && shape.names.len() > 1).then_some(Head { shape, weights })
    }

    pub fn guess(&self, meaning: &[f32]) -> Option<Guess> {
        let Shape { names, size, scale, score: least, margin } = &self.shape;
        let length = meaning.iter().map(|v| v * v).sum::<f32>().sqrt();
        if meaning.len() != *size || length == 0.0 { return None }
        let strengths: Vec<f32> = self.weights.chunks_exact(size + 1).map(|row| row[*size] + row.iter().zip(meaning).map(|(weight, v)| weight * v / length * scale).sum::<f32>()).collect();
        let most = strengths.iter().copied().fold(f32::MIN, f32::max);
        let all: f32 = strengths.iter().map(|strength| (strength - most).exp()).sum();
        let mut chances: Vec<(f32, &String)> = strengths.iter().map(|strength| (strength - most).exp() / all).zip(names).collect();
        chances.sort_by(|one, other| other.0.total_cmp(&one.0));
        let (score, intent) = chances[0];
        Some(Guess { intent: intent.clone(), score, is_sure: score >= *least && score - chances[1].0 >= *margin })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn head() -> Head {
        let mut file = br#"{"names":["up","down"],"size":2,"scale":10.0,"score":0.5,"margin":0.5}"#.to_vec();
        file.push(b'\n');
        for number in [1.0f32, 0.0, 0.0, 0.0, 1.0, 0.0] { file.extend(number.to_le_bytes()) }
        Head::read(&file).unwrap()
    }

    #[test]
    fn it_is_sure_only_when_one_stands_out() {
        let clear = head().guess(&[3.0, 0.0]).unwrap();
        assert_eq!((clear.intent.as_str(), clear.is_sure), ("up", true));
        assert!(!head().guess(&[1.0, 1.0]).unwrap().is_sure);
        assert_eq!(head().guess(&[0.0, 0.0]), None);
        assert_eq!(head().guess(&[1.0]), None);
    }

    #[test]
    fn what_goes_with_the_island_is_whole() {
        for model in super::super::MODELS { assert!(Head::read(model.head).is_some_and(|head| head.shape.names.iter().any(|name| name == "ai")), "{}", model.id) }
        assert!(Head::read(b"{}\n").is_none());
    }
}
