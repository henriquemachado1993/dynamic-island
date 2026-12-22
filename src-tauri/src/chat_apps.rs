//! Which chat a Windows notification belongs to, by the app that sent it or the site behind a browser.

pub struct ChatApp {
    pub key: &'static str,
    /// Found in the app's id or name.
    word: &'static str,
    hosts: &'static [&'static str],
    pub url: &'static str,
}

pub const CHAT_APPS: [ChatApp; 9] = [
    ChatApp { key: "whatsapp", word: "whatsapp", hosts: &["web.whatsapp.com"], url: "https://web.whatsapp.com" },
    ChatApp { key: "teams", word: "teams", hosts: &["teams.microsoft.com", "teams.live.com", "teams.cloud.microsoft"], url: "https://teams.microsoft.com" },
    ChatApp { key: "slack", word: "slack", hosts: &["app.slack.com"], url: "https://app.slack.com/client" },
    ChatApp { key: "discord", word: "discord", hosts: &["discord.com"], url: "https://discord.com/app" },
    ChatApp { key: "telegram", word: "telegram", hosts: &["web.telegram.org"], url: "https://web.telegram.org" },
    ChatApp { key: "signal", word: "signal-desktop", hosts: &[], url: "" },
    ChatApp { key: "messenger", word: "messenger", hosts: &["www.messenger.com", "www.facebook.com"], url: "https://www.messenger.com" },
    ChatApp { key: "instagram", word: "instagram", hosts: &["www.instagram.com"], url: "https://www.instagram.com/direct/inbox" },
    ChatApp { key: "googlechat", word: "google chat", hosts: &["chat.google.com"], url: "https://chat.google.com" },
];

pub fn chat_app(key: &str) -> Option<&'static ChatApp> {
    CHAT_APPS.iter().find(|app| app.key == key)
}

/// What a notification says and which chat it came from.
#[derive(Debug, PartialEq)]
pub struct Said {
    pub app: &'static str,
    pub from_site: bool,
    pub sender: String,
    pub text: String,
}

/// `site` is the address a browser signed with, empty for other apps.
pub fn read_said(sender_app: &str, site: &str, lines: Vec<String>) -> Option<Said> {
    let named = CHAT_APPS.iter().find(|app| sender_app.to_lowercase().contains(app.word));
    let app = named.or_else(|| CHAT_APPS.iter().find(|app| app.hosts.contains(&site)))?;
    let mut lines = lines.into_iter().map(|line| line.trim().to_string()).filter(|line| !line.is_empty());
    let sender = lines.next()?;
    let text = lines.collect::<Vec<_>>().join("\n").chars().take(500).collect();
    Some(Said { app: app.key, from_site: named.is_none(), sender, text })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(app: &str, site: &str, lines: &[&str]) -> Option<(&'static str, bool, String, String)> {
        read_said(app, site, lines.iter().map(|l| l.to_string()).collect()).map(|s| (s.app, s.from_site, s.sender, s.text))
    }

    #[test]
    fn installed_apps_and_sites_are_recognized() {
        assert_eq!(said("5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App", "", &["Ana", "oi"]), Some(("whatsapp", false, "Ana".into(), "oi".into())));
        assert_eq!(said("MSTeams_8wekyb3d8bbwe!MSTeams", "", &["Bia", "Vendas", "reunião"]), Some(("teams", false, "Bia".into(), "Vendas\nreunião".into())));
        assert_eq!(said("com.squirrel.slack.slack", "", &["#geral", "Caio: ok"]), Some(("slack", false, "#geral".into(), "Caio: ok".into())));
        assert_eq!(said("Chrome", "web.whatsapp.com", &["Ana", "oi"]), Some(("whatsapp", true, "Ana".into(), "oi".into())));
    }

    #[test]
    fn everything_else_is_left_alone() {
        assert_eq!(said("Chrome", "shop.com", &["Sale", "see web.whatsapp.com"]), None);
        assert_eq!(said("Chrome", "", &["News", "today"]), None);
        assert_eq!(said("Microsoft.Outlook", "", &["Bank", "code 123"]), None);
        assert_eq!(said("com.squirrel.slack.slack", "", &[]), None);
    }
}
