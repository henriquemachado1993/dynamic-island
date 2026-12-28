//! Names in English, by how a voice in Portuguese has to read them. Each spelling was heard in two voices and written down
//! by Parakeet, and only those understood more often than the name itself are here: Chrome, Discord, Netflix and others
//! were already right. "Cursor" is out because it is a word of ours too.

pub const NAMES: &[(&str, &str)] = &[
    // Programs and sites
    ("AirPods", "Érpódis"), ("Apple", "Épol"), ("Apple Music", "Épol Miúsic"), ("Bluetooth", "Blutúfi"), ("Brave", "Brêivi"), ("Canva", "Cânva"), ("ChatGPT", "Tchéti Gê Pê Tê"),
    ("Claude", "Clódi"), ("Claude Code", "Clódi Côudi"), ("Copilot", "Copáilot"), ("Counter-Strike", "Cáunter Istráiqui"), ("Edge", "Édji"), ("Excel", "Ecséu"), ("Facebook", "Feicebúqui"),
    ("Figma", "Fíguima"), ("Firefox", "Fáierfox"), ("Game Pass", "Guêimi Pés"), ("Gemini", "Djêminai"), ("GitHub", "Guitirrábi"), ("GitLab", "Guitilébi"), ("Gmail", "Dji meiou"),
    ("Google", "Gúgou"), ("Google Drive", "Gúgou Dráivi"), ("Google Meet", "Gúgou Míti"), ("Grok", "Gróqui"), ("iFood", "Aifúdi"), ("iPhone", "Aifôni"), ("LinkedIn", "Linquedím"),
    ("Microsoft", "Maicrossófiti"), ("Microsoft Teams", "Maicrossófiti Tímis"), ("Minecraft", "Maincráfiti"), ("Notion", "Nôuxon"), ("Nvidia", "Envídia"), ("Ollama", "Olama"), ("OneDrive", "Uan Dráivi"),
    ("OpenAI", "Ôupen Êi Ái"), ("PowerPoint", "Páuer Póinti"), ("Prime Video", "Práime Vídeo"), ("Python", "Páiton"), ("Skype", "Iscáipi"), ("Slack", "Isléqui"), ("Spotify", "Ispótifai"),
    ("Steam", "Istím"), ("TikTok", "Tíqui Tóqui"), ("Trello", "Trélou"), ("TypeScript", "Taipe Iscrípti"), ("Uber", "Úber"), ("Visual Studio Code", "Víjual Istúdio Côudi"), ("WhatsApp", "Uótizápi"), ("Wi-Fi", "uai fai"), ("WiFi", "uai fai"),
    ("Xbox", "Équis bóquis"), ("YouTube", "Iutúbi"), ("YouTube Music", "Iutúbi Miúsic"), ("Zoom", "Zum"),
    // These two are understood as they are, and "Google" alone would change them.
    ("Google Agenda", "Google Agenda"), ("Google Maps", "Google Maps"),
    // Words of every day
    ("app", "épi"), ("apps", "épis"), ("backup", "bécápi"), ("backups", "bécápis"), ("bug", "bâgui"), ("bugs", "bâguis"), ("cache", "quéchi"), ("commit", "comíti"), ("commits", "comítis"), ("desktop", "désquitópi"),
    ("download", "daunlôudi"), ("downloads", "daunlôudes"), ("e-mail", "iméil"), ("e-mails", "iméils"), ("email", "iméil"), ("emails", "iméils"), ("feedback", "fídibéqui"), ("inbox", "inbóquis"),
    ("login", "loguím"), ("mouse", "máusi"), ("notebook", "nôutibúqui"), ("notebooks", "nôutibúquis"), ("online", "onláini"), ("playlist", "plêilist"), ("playlists", "plêilists"), ("prompt", "prômpiti"),
    ("prompts", "prômpitis"), ("release", "rilízi"), ("releases", "rilízis"), ("screenshot", "iscrínxóti"), ("screenshots", "iscrínxótis"), ("site", "saite"), ("sites", "saites"), ("software", "sófitiuér"),
    ("streaming", "istrímin"), ("update", "apidêiti"), ("updates", "apidêitis"), ("upload", "aplôudi"), ("uploads", "aplôudis"), ("workflow", "uôrquiflôu"), ("workflows", "uôrquiflôus"),
    // Or a voice says "gigabits"
    ("byte", "báiti"), ("bytes", "báitis"), ("kilobyte", "kilobáiti"), ("kilobytes", "kilobáitis"), ("megabyte", "megabáiti"), ("megabytes", "megabáitis"), ("gigabyte", "gigabáiti"), ("gigabytes", "gigabáitis"), ("terabyte", "terabáiti"), ("terabytes", "terabáitis"),
    // Said letter by letter
    ("CPU", "cê pê ú"), ("GPU", "gê pê ú"), ("HD", "agá dê"), ("HTML", "agá tê éme éle"), ("PDF", "pê dê éfe"), ("PDFs", "pê dê éfes"), ("PR", "pê érre"), ("PRs", "pê érres"), ("RAM", "râmi"), ("SSD", "ésse ésse dê"), ("USB", "u ésse bê"),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_name_is_here_once() {
        let mut names: Vec<_> = NAMES.iter().map(|(name, _)| name.to_lowercase()).collect();
        names.sort();
        names.dedup();
        assert_eq!(names.len(), NAMES.len());
    }
}
