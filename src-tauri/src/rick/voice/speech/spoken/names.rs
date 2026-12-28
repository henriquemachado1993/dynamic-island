//! Names from another language, by how they sound: a voice in Portuguese reads "YouTube" letter by letter as Portuguese.

use regex::Regex;

/// Written by the user in the settings.
#[derive(serde::Deserialize, Clone, Debug, PartialEq)]
pub struct SoundsAs { pub name: String, pub sound: String }

/// All in one pass, so that what a name became is never taken for another name. The longest wins: "Google Drive" before "Google".
pub fn by_sound(text: &str, of_user: &[SoundsAs], ours: &[(&str, &str)]) -> String {
    let of_user = of_user.iter().map(|one| (one.name.trim(), one.sound.trim())).filter(|(name, sound)| !name.is_empty() && !sound.is_empty());
    let mut all: Vec<(&str, &str)> = of_user.chain(ours.iter().copied()).collect();
    // Sorting keeps the order of those of the same length, and so the one of the user first.
    all.sort_by_key(|(name, _)| std::cmp::Reverse(name.chars().count()));
    if all.is_empty() { return text.into() }
    let names = all.iter().map(|(name, _)| regex::escape(name)).collect::<Vec<_>>().join("|");
    let Ok(pattern) = Regex::new(&format!(r"(?i)(^|[^\p{{L}}\p{{N}}])({names})")) else { return text.into() };
    let (mut said, mut at) = (String::new(), 0);
    while let Some(found) = pattern.captures_at(text, at) {
        let (before, name) = (found.get(1).map_or(at, |before| before.end()), found.get(2).map_or("", |name| name.as_str()));
        let end = before + name.len();
        said.push_str(&text[at..before]);
        let is_whole = !text[end..].starts_with(char::is_alphanumeric);
        let sound = all.iter().find(|(known, _)| known.to_lowercase() == name.to_lowercase()).map_or(name, |(_, sound)| sound);
        said.push_str(if is_whole { sound } else { name });
        at = end;
    }
    said + &text[at..]
}

#[cfg(test)]
mod tests {
    use super::*;

    const OURS: &[(&str, &str)] = &[("Google", "Gúgou"), ("Google Drive", "Gúgou Dráivi"), ("app", "épi")];
    fn heard(text: &str, name: &str, sound: &str) -> String { by_sound(text, &[SoundsAs { name: name.into(), sound: sound.into() }], OURS) }

    #[test]
    fn whole_names_are_changed_and_the_longest_wins() {
        assert_eq!(heard("O google, o Google Drive e o app do Googleplex.", "", ""), "O Gúgou, o Gúgou Dráivi e o épi do Googleplex.");
        assert_eq!(heard("aplicação app", "", ""), "aplicação épi");
    }

    #[test]
    fn the_one_of_the_user_wins_and_may_have_any_letter() {
        assert_eq!(heard("Google", "google", "Gugl"), "Gugl");
        assert_eq!(heard("Use C++ (ou C#).", "C++", "cê mais mais"), "Use cê mais mais (ou C#).");
        assert_eq!(heard("Ana app", "Ana", "app"), "app épi");
    }
}
