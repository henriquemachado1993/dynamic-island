//! Looking for something inside a site: "queen" in YouTube. The words are the user's, and the place comes from this list.

use super::plain_words::{plain, words};

/// How it is called, all together and without accents, its name, and what the words go after.
const SEARCHES: &[(&[&str], &str, &str)] = &[
    (&["youtube"], "YouTube", "https://www.youtube.com/results?search_query="), (&["youtubemusic"], "YouTube Music", "https://music.youtube.com/search?q="), (&["google", "internet", "web"], "Google", "https://www.google.com/search?q="), (&["googleimagens", "googleimages"], "Google Imagens", "https://www.google.com/search?udm=2&q="),
    (&["googlemaps", "maps", "mapa", "mapas"], "Google Maps", "https://www.google.com/maps/search/"), (&["spotify"], "Spotify", "https://open.spotify.com/search/"), (&["netflix"], "Netflix", "https://www.netflix.com/search?q="), (&["twitch"], "Twitch", "https://www.twitch.tv/search?term="), (&["tiktok"], "TikTok", "https://www.tiktok.com/search?q="),
    (&["wikipedia"], "Wikipédia", "https://pt.wikipedia.org/w/index.php?search="), (&["reddit"], "Reddit", "https://www.reddit.com/search/?q="), (&["github"], "GitHub", "https://github.com/search?q="), (&["stackoverflow"], "Stack Overflow", "https://stackoverflow.com/search?q="), (&["pinterest"], "Pinterest", "https://www.pinterest.com/search/pins/?q="), (&["twitter", "x"], "X", "https://x.com/search?q="), (&["linkedin"], "LinkedIn", "https://www.linkedin.com/search/results/all/?keywords="),
    (&["amazon"], "Amazon", "https://www.amazon.com.br/s?k="), (&["mercadolivre"], "Mercado Livre", "https://lista.mercadolivre.com.br/"), (&["shopee"], "Shopee", "https://shopee.com.br/search?keyword="), (&["aliexpress"], "AliExpress", "https://www.aliexpress.com/wholesale?SearchText="), (&["kabum"], "KaBuM!", "https://www.kabum.com.br/busca/"), (&["magalu", "magazineluiza"], "Magalu", "https://www.magazineluiza.com.br/busca/"), (&["steam"], "Steam", "https://store.steampowered.com/search/?term="),
];
const LONGEST: usize = 200;
const LONGEST_PLACE: usize = 3;
/// Between the place and the words: "no YouTube por bolo".
const JOINS: &[&str] = &["por", "sobre", "for", "about", "o", "a", "um", "uma"];

pub struct Search { pub name: &'static str, pub address: String, pub words: String }

fn hidden(text: &str) -> String {
    text.bytes().map(|byte| if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) { (byte as char).to_string() } else { format!("%{byte:02X}") }).collect()
}
pub fn inside(place: &str, wanted: &str) -> Option<Search> {
    let (place, wanted) = (words(place).concat(), wanted.trim());
    if words(wanted).is_empty() || wanted.len() > LONGEST { return None }
    SEARCHES.iter().find(|(called, ..)| called.contains(&place.as_str())).map(|(_, name, before)| Search { name, address: format!("{before}{}", hidden(wanted)), words: wanted.into() })
}
/// "youtube bolo de cenoura": where the name of the place ends is only known here.
pub fn place_first(rest: &str) -> Option<Search> {
    let all: Vec<_> = rest.split_whitespace().collect();
    (1..=LONGEST_PLACE.min(all.len())).rev().find_map(|many| {
        let after = &all[many..];
        let after = if after.first().is_some_and(|word| JOINS.contains(&plain(word).as_str())) { &after[1..] } else { after };
        inside(&all[..many].join(" "), &after.join(" "))
    })
}
/// The program of Spotify takes the search itself.
pub fn in_its_program(search: &Search) -> Option<String> { (search.name == "Spotify").then(|| format!("spotify:search:{}", hidden(&search.words))) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_words_go_whole_and_nothing_in_them_changes_the_address() {
        let address = |place: &str, words: &str| inside(place, words).map(|search| search.address);
        assert_eq!(address("YouTube", "bolo de cenoura fácil").as_deref(), Some("https://www.youtube.com/results?search_query=bolo%20de%20cenoura%20f%C3%A1cil"));
        assert_eq!(address("mercado livre", "a/b?c=1&d#e").as_deref(), Some("https://lista.mercadolivre.com.br/a%2Fb%3Fc%3D1%26d%23e"));
        for (place, words) in [("documentos", "contrato"), ("youtube", " "), ("30", "volume"), ("meu banco", "x")] { assert_eq!(address(place, words), None, "{place}") }
    }

    #[test]
    fn the_place_may_come_before_the_words() {
        let found = |rest: &str| place_first(rest).map(|search| (search.name, search.words));
        assert_eq!(found("YouTube por bolo de cenoura"), Some(("YouTube", "bolo de cenoura".into())));
        assert_eq!(found("Mercado Livre fone bluetooth"), Some(("Mercado Livre", "fone bluetooth".into())));
        assert_eq!(found("YouTube Music Queen"), Some(("YouTube Music", "Queen".into())));
        assert_eq!(found("YouTube"), None);
        assert_eq!(found("Documentos o contrato"), None);
    }

    #[test]
    fn every_search_makes_a_whole_address() {
        for (called, name, _) in SEARCHES { for one in *called { let search = inside(one, "a b").unwrap(); assert!(super::super::sites::is_web_address(&search.address) && search.name == *name, "{one}") } }
    }
}
