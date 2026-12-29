/* What is watched, and not listened to: series, films and lives. It takes the place of the music player, which is the same
   door in the island (music.js), with what a video needs: going back a little, and when it ends. */

Object.assign(P, {
  back10: '<path d="M4 4v4h4M4.600 8a8.500 8.500 0 1 1-1 5.500"/><path d="M9.500 10v5M12.200 11.200a1.300 1.300 0 0 1 2.600 0v2.600a1.300 1.300 0 0 1-2.600 0z"/>',
  forward10: '<path d="M20 4v4h-4M19.400 8a8.500 8.500 0 1 0 1 5.500"/><path d="M9.500 10v5M12.200 11.200a1.300 1.300 0 0 1 2.600 0v2.600a1.300 1.300 0 0 1-2.600 0z"/>',
  film: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M8 5v14M16 5v14M3.500 9.700H8M3.500 14.300H8M16 9.700h4.500M16 14.300h4.500"/>'
});
/* YouTube is left out: it is as much for music. These two have no official file among the open sets of logos. */
const ONLY_NAMED = { disneyplus: 'Disney+', globoplay: 'Globoplay' };
const VIDEO_SITES = new Set(['netflix', 'primevideo', 'hbomax', 'appletv', 'paramountplus', 'crunchyroll', 'twitch', 'vimeo', ...Object.keys(ONLY_NAMED)]);
const isVideo = media => VIDEO_SITES.has(media?.source);
const isWatching = () => !!sys?.media?.playing && isVideo(sys.media);
const isLive = media => isVideo(media) && !(media.duration > 0) && !media.can_seek;

/* Prime Video tells Windows "Prime Video: The X-Files - Season 1" */
const NAMED_BY_PRIME = /^Prime Video:\s*/i, WITH_SEASON = /^(.+?)\s+[-–]\s+((?:season|temporada)\s+\d+.*)$/i;
/* { title, by } to be shown, not escaped: `by` is the artist or, in a video, what it is and where it comes from */
function mediaNames(media) {
  if (!isVideo(media)) return { title: media.title, by: media.artist };
  const service = BRAND_NAMES[media.source] ?? ONLY_NAMED[media.source], whole = media.title.replace(NAMED_BY_PRIME, ''), [, title = whole, season] = whole.match(WITH_SEASON) ?? [];
  return { title: title || service, by: [...new Set([media.episode ?? season ?? media.artist, service])].filter(Boolean).join(' · ') };
}

/* ---------- moving in it ---------- */
const SKIP_SECONDS = 10, STILL_MOVING_MS = 2000;
/* the page takes a moment to say where it is now, and clicks in a row add up */
let movedTo = null;
function skipInVideo(by) {
  const { duration, title } = sys.media, now = Date.now(), from = movedTo?.title === title && now - movedTo.at < STILL_MOVING_MS ? movedTo.seconds : songTime();
  movedTo = { title, at: now, seconds: Math.max(0, Math.min(duration || Infinity, from + by)) };
  control('seek', movedTo.seconds);
}
A.skip = by => skipInVideo(+by);
values.endsat = () => { const left = (sys?.media?.duration ?? 0) - songTime(); return dateText(new Date(Date.now() + left * 1000), { hour: '2-digit', minute: '2-digit' }) };

const skipButton = (by, look = 'n') => bt('skip:' + by, by < 0 ? 'back10' : 'forward10', tr(by < 0 ? 'video.back' : 'video.forward', { n: SKIP_SECONDS }), look);
const videoControls = media => `${media.can_previous ? bt('cmd:prev', 'prev', tr('music.previous'), 'n', 1) : ''}${media.can_seek ? skipButton(-SKIP_SECONDS) : ''}${bt('cmd:toggle', media.playing ? 'pause' : 'play', media.playing ? tr('common.pause') : tr('music.play'), 'on', 1)}${media.can_seek ? skipButton(SKIP_SECONDS) : ''}${media.can_next ? bt('cmd:next', 'next', tr('music.next'), 'n', 1) : ''}`;
/* the open player, with the parts of the one of music */
function videoPlayer(media) {
  const { title, by } = mediaNames(media), when = isLive(media) ? tr('video.live') : media.duration > 0 ? tr('video.ends_at', { time: T('endsat') }) : '';
  return `<div class="x" style="--w:400px"><div class="r">${coverWithSource()}<div class="g"><b>${esc(title)}</b><small>${esc(by)}</small>${when ? `<small>${when}</small>` : ''}</div>${eq()}${hub()}</div>${playersChoice(media)}${playedBar(media, tr('video.position'))}
    <div class="r" style="justify-content:center;margin-top:6px">${videoControls(media)}${bt('mixer', 'mixer', tr('mixer.title'), 'n')}</div></div>`;
}
