/* What is watched, and not listened to: series, films and lives. */

/* YouTube is left out: it is as much for music */
const VIDEO_SITES = new Set(['netflix', 'primevideo', 'twitch', 'vimeo']);
const isVideo = media => VIDEO_SITES.has(media?.source);
