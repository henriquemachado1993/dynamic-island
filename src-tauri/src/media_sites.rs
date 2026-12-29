//! The sites of music and video the island knows, by the name in their tabs and by their address.

/// Longer names first: "YouTube Music" also contains "YouTube".
const SITES: [(&str, &str); 18] = [
    ("youtube music", "ytmusic"),
    ("youtube", "youtube"),
    ("deezer", "deezer"),
    ("spotify", "spotify"),
    ("soundcloud", "soundcloud"),
    ("apple music", "applemusic"),
    ("amazon music", "amazonmusic"),
    ("prime video", "primevideo"),
    ("netflix", "netflix"),
    ("twitch", "twitch"),
    ("tidal", "tidal"),
    ("vimeo", "vimeo"),
    ("hbo max", "hbomax"),
    ("disney+", "disneyplus"),
    ("globoplay", "globoplay"),
    ("apple tv", "appletv"),
    ("paramount+", "paramountplus"),
    ("crunchyroll", "crunchyroll"),
];
const HOSTS: [(&str, &str); 20] = [
    ("music.youtube.com", "ytmusic"),
    ("youtube.com", "youtube"),
    ("deezer.com", "deezer"),
    ("spotify.com", "spotify"),
    ("soundcloud.com", "soundcloud"),
    ("music.apple.com", "applemusic"),
    ("music.amazon.com", "amazonmusic"),
    ("music.amazon.com.br", "amazonmusic"),
    ("primevideo.com", "primevideo"),
    ("netflix.com", "netflix"),
    ("twitch.tv", "twitch"),
    ("tidal.com", "tidal"),
    ("vimeo.com", "vimeo"),
    ("hbomax.com", "hbomax"),
    ("max.com", "hbomax"),
    ("disneyplus.com", "disneyplus"),
    ("globoplay.globo.com", "globoplay"),
    ("tv.apple.com", "appletv"),
    ("paramountplus.com", "paramountplus"),
    ("crunchyroll.com", "crunchyroll"),
];
/// Prime Video is also a part of the shop, in every country.
const SHOP: &str = "amazon.";
const VIDEO_IN_THE_SHOP: &str = "/gp/video";

/// Pages write names between invisible marks of the direction of the writing, and with a space that does not break: HBO
/// Max does both in its tab.
fn plain(text: &str) -> String {
    text.chars().filter(|letter| !INVISIBLE.contains(letter)).map(|letter| if letter == '\u{a0}' { ' ' } else { letter }).collect()
}
const INVISIBLE: [char; 6] = ['\u{2066}', '\u{2067}', '\u{2068}', '\u{2069}', '\u{200e}', '\u{200f}'];

pub fn lookup(table: &[(&str, &'static str)], text: &str) -> Option<&'static str> {
    let text = plain(text).to_lowercase();
    table.iter().find(|(word, _)| text.contains(word)).map(|(_, source)| *source)
}
pub fn site_named(text: &str) -> Option<&'static str> { lookup(&SITES, text) }

pub fn site_at(address: &str) -> Option<&'static str> {
    let address = address.split_once("://").map_or(address, |(_, rest)| rest).to_lowercase();
    let host = address.split(['/', '?', ':']).next()?;
    let known = HOSTS.iter().find(|(site, _)| host == *site || host.ends_with(&format!(".{site}"))).map(|(_, source)| *source);
    let path = address[host.len()..].split('?').next().unwrap_or_default();
    known.or_else(|| ((host.starts_with(SHOP) || host.contains(&format!(".{SHOP}"))) && path.contains(VIDEO_IN_THE_SHOP)).then_some("primevideo"))
}

/// HBO Max tells Windows the name of the series, and writes the one of the episode only in its tab.
pub fn has_episodes_in_tab(site: &str) -> bool { site == "hbomax" }
pub fn episode_in(tab: &str, title: &str) -> Option<String> {
    let tab = plain(tab);
    let name = tab.rsplit_once(" • HBO Max")?.0.trim();
    (!name.is_empty() && name != plain(title).trim()).then(|| name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_is_known_by_its_address() {
        for (address, site) in [
            ("https://www.youtube.com/watch?v=1", Some("youtube")), ("music.youtube.com/watch", Some("ytmusic")), ("play.hbomax.com/video/watch/1", Some("hbomax")), ("globoplay.globo.com/v/1", Some("globoplay")),
            ("www.amazon.com.br/gp/video/detail/1", Some("primevideo")), ("amazon.com/Movie/gp/video/detail/1", Some("primevideo")), ("www.amazon.com.br/dp/1", None), ("www.amazon.com/s?k=/gp/video", None),
            ("notamazon.com/gp/video", None), ("notdeezer.com", None), ("example.com/deezer.com", None), ("ge.globo.com", None), ("climax.com", None),
        ] { assert_eq!(site_at(address), site, "{address}") }
    }

    #[test]
    fn the_episode_comes_from_the_tab_and_only_when_it_says_more_than_the_title() {
        assert_eq!(episode_in("\u{2068}Red Tide\u{2069} • HBO\u{a0}Max - Audio playing", "The Mentalist").as_deref(), Some("Red Tide"));
        assert_eq!(episode_in("\u{2068}Dune\u{2069} • HBO\u{a0}Max — Mozilla Firefox", "Dune"), None);
        assert_eq!(episode_in("HBO Max", "The Mentalist"), None);
    }
}
