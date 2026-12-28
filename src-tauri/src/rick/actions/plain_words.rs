//! Names as people type them: without capitals or accents.

fn without_accent(letter: char) -> char {
    match letter {
        'á' | 'à' | 'â' | 'ã' | 'ä' | 'å' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        other => other,
    }
}

pub fn plain(text: &str) -> String {
    // Files that came from a Mac carry the accent as a letter of its own.
    text.to_lowercase().chars().filter(|letter| !('\u{300}'..='\u{36f}').contains(letter)).map(without_accent).collect()
}

pub fn words(text: &str) -> Vec<String> {
    plain(text).split(|letter: char| !letter.is_alphanumeric()).filter(|word| !word.is_empty()).map(String::from).collect()
}

/// The same name, however it is written.
pub fn same_name(one: &str, other: &str) -> bool { let one = words(one).concat(); !one.is_empty() && one == words(other).concat() }

/// How well a name answers what was asked for: 0 is the name itself. None when a word is missing.
pub fn closeness(name: &str, asked: &str) -> Option<u8> {
    let (name, wanted) = (plain(name), words(asked));
    if !wanted.iter().all(|word| name.contains(word)) { return None }
    let (name, asked) = (words(&name).join(" "), wanted.join(" "));
    Some(if name == asked { 0 } else if name.starts_with(&asked) { 1 } else { 2 })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accents_and_capitals_do_not_matter() {
        assert_eq!(plain("RELATÓRIO de Março"), "relatorio de marco");
        assert_eq!(plain("cafe\u{301}"), "cafe");
        assert_eq!(words("Nota-Fiscal_2026.pdf"), ["nota", "fiscal", "2026", "pdf"]);
    }

    #[test]
    fn the_closest_name_comes_first() {
        assert_eq!(closeness("Spotify", "spotify"), Some(0));
        assert_eq!(closeness("Word 2024", "word"), Some(1));
        assert_eq!(closeness("Microsoft Word", "word"), Some(2));
        assert_eq!(closeness("Excel", "word"), None);
    }
}
