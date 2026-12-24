//! What Supertonic is given to read: one sentence at a time, so he begins with the first while the others are made, and
//! each letter as the number the model knows.

use windows::Win32::Globalization::{NormalizationKD, NormalizeString};

/// Longer than this, the voice loses itself.
const MOST_LETTERS: usize = 300;
const ENDS: [char; 3] = ['.', '!', '?'];

pub fn sentences(text: &str) -> Vec<String> {
    let (mut all, mut now) = (vec![], String::new());
    for word in text.split_whitespace() {
        if now.chars().count() + word.chars().count() > MOST_LETTERS && !now.is_empty() { all.push(std::mem::take(&mut now)) }
        if !now.is_empty() { now.push(' ') }
        now.push_str(word);
        // "3." may be part of a number or of a list, and is too short to be said alone.
        if word.ends_with(ENDS) && word.chars().any(char::is_alphabetic) { all.push(std::mem::take(&mut now)) }
    }
    if !now.is_empty() { all.push(now) }
    all
}

/// The letter apart from its accent, as the model learned them.
fn taken_apart(text: &str) -> String {
    let letters: Vec<u16> = text.encode_utf16().collect();
    let mut apart = vec![0; letters.len() * 4 + 16];
    let count = unsafe { NormalizeString(NormalizationKD, &letters, Some(&mut apart)) };
    if count > 0 { String::from_utf16_lossy(&apart[..count as usize]) } else { text.into() }
}

/// `known` has the number of each letter, by its place in Unicode. What the model does not know, such as a drawing, is
/// left out. Empty when nothing is left to say.
pub fn numbers(sentence: &str, language: &str, known: &[i32]) -> Vec<i64> {
    let number = |letter: char| known.get(letter as usize).copied().filter(|number| *number >= 0).map(i64::from);
    let mut said: String = taken_apart(sentence).chars().map(|letter| match letter { '–' | '—' | '‑' => '-', '“' | '”' => '"', '‘' | '’' => '\'', '_' | '*' | '#' | '`' | '|' | '/' => ' ', other => other }).filter(|letter| number(*letter).is_some()).collect();
    said = said.split_whitespace().collect::<Vec<_>>().join(" ");
    if !said.chars().any(char::is_alphanumeric) { return vec![] }
    if !said.ends_with(|letter: char| letter.is_ascii_punctuation()) { said.push('.') }
    format!("<{language}>{said}</{language}>").chars().filter_map(number).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn he_begins_with_the_first_sentence() {
        assert_eq!(sentences("Pronto! Criei o lembrete. Quer mais?"), ["Pronto!", "Criei o lembrete.", "Quer mais?"]);
        assert_eq!(sentences("São 3. 5 arquivos"), ["São 3. 5 arquivos"]);
        assert!(sentences("  ").is_empty());
    }

    #[test]
    fn a_sentence_without_end_is_cut_between_words() {
        let all = sentences(&"palavra ".repeat(100));
        assert!(all.len() > 1 && all.iter().all(|sentence| sentence.chars().count() <= MOST_LETTERS + 1 && sentence.ends_with("palavra")));
    }

    #[test]
    fn letters_become_numbers_and_what_is_unknown_is_left_out() {
        // Knows only the simple letters, and the loose accent of "á".
        let known: Vec<i32> = (0..0x400).map(|letter| if (32..127).contains(&letter) || letter == 0x301 { letter } else { -1 }).collect();
        let read = |text: &str| numbers(text, "pt", &known).into_iter().map(|number| char::from_u32(number as u32).unwrap()).collect::<String>();
        assert_eq!(read("Olá 🎉 **você**"), "<pt>Ola\u{301} voce</pt>".replace("voce", "voce."));
        assert_eq!(read("🎉"), "");
        assert_eq!(read("Pronto!"), "<pt>Pronto!</pt>");
    }
}
