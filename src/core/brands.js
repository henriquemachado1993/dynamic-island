/* Official logos of apps and sites, kept in src/brands. Where each came from: src/brands/README.md. */

const BRAND_NAMES = {
  youtube: 'YouTube', ytmusic: 'YouTube Music', spotify: 'Spotify', deezer: 'Deezer', soundcloud: 'SoundCloud', applemusic: 'Apple Music', amazonmusic: 'Amazon Music',
  primevideo: 'Prime Video', netflix: 'Netflix', hbomax: 'HBO Max', appletv: 'Apple TV', paramountplus: 'Paramount+', crunchyroll: 'Crunchyroll', twitch: 'Twitch', tidal: 'TIDAL', vimeo: 'Vimeo', vlc: 'VLC', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', brave: 'Brave', opera: 'Opera',
  whatsapp: 'WhatsApp', teams: 'Teams', slack: 'Slack', discord: 'Discord', telegram: 'Telegram', signal: 'Signal', messenger: 'Messenger', instagram: 'Instagram', googlechat: 'Google Chat', claude: 'Claude', codex: 'Codex', copilot: 'Copilot', grok: 'Grok', antigravity: 'Antigravity', github: 'GitHub'
};
const brandLogo = (brand, look = '') => BRAND_NAMES[brand] ? `<img class="brand ${look}" src="brands/${brand}.svg" alt="${BRAND_NAMES[brand]}" draggable="false">` : '';
const coverWithSource = small => `<span class="sourced">${cover(small)}${art || !isVideo(sys?.media) ? brandLogo(sys?.media?.source, 'source') : ''}</span>`;
