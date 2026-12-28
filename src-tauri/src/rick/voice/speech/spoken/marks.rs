//! What is only for the eyes: drawings, marks of a text, addresses. The voice would read them aloud, or stumble on them.

use regex::{Captures, Regex};
use std::sync::LazyLock;

macro_rules! pattern { ($name:ident, $text:literal) => { static $name: LazyLock<Regex> = LazyLock::new(|| Regex::new($text).expect($text)); } }
pattern!(LINK, r"\[([^\]\n]+)\]\((?:[^()\s]+)\)");
pattern!(ADDRESS, r"(?i)\bhttps?://(?:www\.)?([^\s/?#]+)([^\s]*)");
pattern!(DRAWINGS, r"[\p{Extended_Pictographic}\x{FE0F}\x{200D}\x{1F3FB}-\x{1F3FF}\x{1F1E6}-\x{1F1FF}&&[^\d#*©®™]]+");
pattern!(MARKS, r"(?m)^\s*(?:#{1,6}|[-*•])\s+|\*+|`+|_{2,}|~~");
// Between two numbers it is said, by who reads the numbers.
pattern!(DASH, r"(\d[°%]?)?\s*[–—]\s*");
pattern!(ARROW, r"\s*(?:→|›|»|\s>\s|\||•|\s·\s)\s*");
pattern!(FOLDER, r"\b([A-Za-z]):[\\/]+");
pattern!(LINES, r"([.!?:;,…]?)\s*\n\s*");
pattern!(SPACES, r"\s+([,.!?;:])(\s|$)");
pattern!(COMMAS, r"(?:,\s*){2,}");

/// Of an address only the site is worth hearing.
fn site(found: &Captures) -> String {
    let end = found[2].chars().next_back().filter(|end| ".,!?;:)".contains(*end)).map(String::from).unwrap_or_default();
    format!("{}{end}", found[1].trim_end_matches(['.', ',', '!', '?', ';', ')'])).trim_end().to_string() + if found[2].is_empty() && found[1].ends_with(['.', ',', '!', '?']) { &found[1][found[1].len() - 1..] } else { "" }
}

pub fn without_marks(text: &str) -> String {
    let text = LINK.replace_all(text, "$1");
    let text = ADDRESS.replace_all(&text, site);
    let text = MARKS.replace_all(&text, "");
    let text = DRAWINGS.replace_all(&text, "");
    let text = LINES.replace_all(text.trim(), |found: &Captures| if found[1].is_empty() { ". ".to_string() } else { format!("{} ", &found[1]) });
    let text = DASH.replace_all(&text, |found: &Captures| match found.get(1) { Some(number) => format!("{}–", number.as_str()), None => ", ".into() });
    let text = FOLDER.replace_all(&text, "$1, ");
    ARROW.replace_all(&text, ", ").replace(['“', '”', '„', '«', '»'], "\"").replace('…', "...")
}

/// What was taken out may leave spaces and commas alone.
pub fn tidied(text: &str) -> String {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let text = SPACES.replace_all(&text, "$1$2");
    COMMAS.replace_all(&text, ", ").trim_start_matches([',', ' ']).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_only_for_the_eyes_is_left_out() {
        for (written, left) in [
            ("**Pronto!** 🎉 Veja `isto`.", "Pronto! Veja isto."), ("Abra https://www.github.com/kyutai-labs/x?y=1.", "Abra github.com."), ("Veja [o site](https://a.com/b).", "Veja o site."),
            ("Ajustes › Rick › IA", "Ajustes, Rick, IA"), ("Feito — e salvo", "Feito, e salvo"), ("- um\n- dois", "um. dois"), ("Está em D:/Projetos", "Está em D, Projetos"), ("https://a.com, sim", "a.com, sim"),
        ] { assert_eq!(tidied(&without_marks(written)), left) }
    }
}
