//! The sites of music and video the island knows, by the name in their tabs and by their address.

/// Longer names first: "YouTube Music" also contains "YouTube".
const SITES: [(&str, &str); 12] = [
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
];
const HOSTS: [(&str, &str); 13] = [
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
];
pub fn lookup(table: &[(&str, &'static str)], text: &str) -> Option<&'static str> {
    let text = text.to_lowercase();
    table.iter().find(|(word, _)| text.contains(word)).map(|(_, source)| *source)
}
pub fn site_named(text: &str) -> Option<&'static str> { lookup(&SITES, text) }

pub fn site_at(address: &str) -> Option<&'static str> {
    let address = address.split_once("://").map_or(address, |(_, rest)| rest).to_lowercase();
    let host = address.split(['/', '?', ':']).next()?;
    HOSTS.iter().find(|(site, _)| host == *site || host.ends_with(&format!(".{site}"))).map(|(_, source)| *source)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_is_known_by_its_address() {
        for (address, site) in [
            ("https://www.youtube.com/watch?v=1", Some("youtube")), ("music.youtube.com/watch", Some("ytmusic")),
            ("notdeezer.com", None), ("example.com/deezer.com", None),
        ] { assert_eq!(site_at(address), site, "{address}") }
    }
}
