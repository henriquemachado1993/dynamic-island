//! The sites most people ask for by name. Their front page can be opened without an AI, and carries nothing to anyone.

use super::plain_words::words;

/// The name said, all together and without accents, and the place. Banks are left out on purpose: a wrong one is dangerous.
const SITES: &[(&str, &str, &str)] = &[
    ("youtube", "YouTube", "www.youtube.com"), ("youtubemusic", "YouTube Music", "music.youtube.com"), ("google", "Google", "www.google.com"), ("gmail", "Gmail", "mail.google.com"), ("googlemaps", "Google Maps", "www.google.com/maps"), ("maps", "Google Maps", "www.google.com/maps"),
    ("googledrive", "Google Drive", "drive.google.com"), ("drive", "Google Drive", "drive.google.com"), ("googledocs", "Google Docs", "docs.google.com"), ("googleagenda", "Google Agenda", "calendar.google.com"), ("googlecalendar", "Google Calendar", "calendar.google.com"), ("googletradutor", "Google Tradutor", "translate.google.com"), ("tradutor", "Google Tradutor", "translate.google.com"), ("googletranslate", "Google Translate", "translate.google.com"), ("googlefotos", "Google Fotos", "photos.google.com"), ("googlephotos", "Google Photos", "photos.google.com"), ("googlemeet", "Google Meet", "meet.google.com"),
    ("whatsapp", "WhatsApp Web", "web.whatsapp.com"), ("whatsappweb", "WhatsApp Web", "web.whatsapp.com"), ("telegram", "Telegram", "web.telegram.org"), ("instagram", "Instagram", "www.instagram.com"), ("insta", "Instagram", "www.instagram.com"), ("facebook", "Facebook", "www.facebook.com"), ("face", "Facebook", "www.facebook.com"), ("messenger", "Messenger", "www.messenger.com"), ("threads", "Threads", "www.threads.com"),
    ("twitter", "X", "x.com"), ("x", "X", "x.com"), ("tiktok", "TikTok", "www.tiktok.com"), ("linkedin", "LinkedIn", "www.linkedin.com"), ("reddit", "Reddit", "www.reddit.com"), ("pinterest", "Pinterest", "www.pinterest.com"), ("discord", "Discord", "discord.com/app"),
    ("twitch", "Twitch", "www.twitch.tv"), ("kick", "Kick", "kick.com"), ("netflix", "Netflix", "www.netflix.com"), ("primevideo", "Prime Video", "www.primevideo.com"), ("disneyplus", "Disney+", "www.disneyplus.com"), ("disney", "Disney+", "www.disneyplus.com"), ("hbomax", "HBO Max", "www.hbomax.com"), ("max", "HBO Max", "www.hbomax.com"), ("globoplay", "Globoplay", "globoplay.globo.com"), ("crunchyroll", "Crunchyroll", "www.crunchyroll.com"), ("spotify", "Spotify", "open.spotify.com"), ("deezer", "Deezer", "www.deezer.com"), ("soundcloud", "SoundCloud", "soundcloud.com"),
    ("chatgpt", "ChatGPT", "chatgpt.com"), ("claude", "Claude", "claude.ai"), ("gemini", "Gemini", "gemini.google.com"), ("perplexity", "Perplexity", "www.perplexity.ai"), ("deepseek", "DeepSeek", "chat.deepseek.com"),
    ("github", "GitHub", "github.com"), ("gitlab", "GitLab", "gitlab.com"), ("stackoverflow", "Stack Overflow", "stackoverflow.com"), ("vercel", "Vercel", "vercel.com"), ("figma", "Figma", "www.figma.com"), ("notion", "Notion", "www.notion.com"), ("trello", "Trello", "trello.com"), ("canva", "Canva", "www.canva.com"), ("outlook", "Outlook", "outlook.live.com"), ("office", "Microsoft 365", "www.office.com"),
    ("amazon", "Amazon", "www.amazon.com.br"), ("mercadolivre", "Mercado Livre", "www.mercadolivre.com.br"), ("shopee", "Shopee", "shopee.com.br"), ("aliexpress", "AliExpress", "www.aliexpress.com"), ("magalu", "Magalu", "www.magazineluiza.com.br"), ("kabum", "KaBuM!", "www.kabum.com.br"), ("olx", "OLX", "www.olx.com.br"), ("ifood", "iFood", "www.ifood.com.br"), ("ebay", "eBay", "www.ebay.com"),
    ("wikipedia", "Wikipedia", "www.wikipedia.org"), ("g1", "g1", "g1.globo.com"), ("globo", "globo.com", "www.globo.com"), ("ge", "ge", "ge.globo.com"), ("globoesporte", "ge", "ge.globo.com"), ("uol", "UOL", "www.uol.com.br"), ("hltv", "HLTV", "www.hltv.org"), ("steamdb", "SteamDB", "steamdb.info"),
];
/// Said whole, as "globo.com". Only endings that no file and no program has.
const ENDINGS: &[&str] = &["com", "br", "org", "net", "tv", "gg"];

#[derive(Debug, PartialEq)]
pub struct Site { pub name: String, pub address: String }

/// The site with this name, or with this address when it was said whole.
pub fn called(asked: &str) -> Option<Site> {
    let name = words(asked).concat();
    let known = SITES.iter().find(|(said, ..)| *said == name).map(|(_, name, place)| Site { name: (*name).into(), address: format!("https://{place}") });
    known.or_else(|| said_whole(asked))
}
fn said_whole(asked: &str) -> Option<Site> {
    let place = asked.trim().trim_start_matches("https://").trim_end_matches(['/', '.']).to_lowercase();
    let is_place = place.rsplit_once('.').is_some_and(|(before, ending)| !before.is_empty() && ENDINGS.contains(&ending));
    let address = format!("https://{place}");
    (is_place && !place.contains(['/', '?', '#']) && super::sites::is_web_address(&address)).then_some(Site { name: place, address })
}

/// The name of the site whose front page this is.
pub fn name_of_front(address: &str) -> Option<&'static str> {
    let plain = |place: &str| place.trim_end_matches('/').trim_start_matches("www.").to_lowercase();
    let place = plain(address.strip_prefix("https://")?);
    SITES.iter().find(|(_, _, known)| plain(known) == place).map(|(_, name, _)| *name)
}
pub fn host_of(address: &str) -> &str { address.strip_prefix("https://").unwrap_or_default().split(['/', '?', '#']).next().unwrap_or_default() }
/// Whether it is one of the list, whatever the page.
pub fn is_known_host(host: &str) -> bool {
    let plain = |host: &str| host.trim_start_matches("www.").to_lowercase();
    SITES.iter().any(|(_, _, place)| plain(place.split('/').next().unwrap_or_default()) == plain(host))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_is_found_by_the_name_people_say() {
        let address = |asked: &str| called(asked).map(|site| site.address);
        for (asked, found) in [("YouTube", "https://www.youtube.com"), ("you tube", "https://www.youtube.com"), ("mercado livre", "https://www.mercadolivre.com.br"), ("Wikipédia", "https://www.wikipedia.org"), ("globo.com", "https://globo.com"), ("www.uol.com.br", "https://www.uol.com.br")] { assert_eq!(address(asked).as_deref(), Some(found), "{asked}") }
        for asked in ["relatorio.pdf", "node.js", "meu site", "", "a.com/x?y=1", "evil@a.com", "192.168.0.1", "meu banco"] { assert_eq!(address(asked), None, "{asked}") }
    }

    #[test]
    fn a_front_page_has_the_name_of_its_site_and_a_page_inside_does_not() {
        assert_eq!(name_of_front("https://youtube.com/"), Some("YouTube"));
        assert_eq!(name_of_front("https://www.youtube.com/watch?v=1"), None);
    }

    #[test]
    fn every_site_of_the_list_can_be_opened_and_is_there_once() {
        let mut seen = std::collections::HashSet::new();
        for (said, _, place) in SITES {
            assert!(super::super::sites::is_web_address(&format!("https://{place}")), "{place}");
            assert_eq!(words(said).concat(), *said);
            assert!(seen.insert(said), "{said} twice");
        }
    }
}
