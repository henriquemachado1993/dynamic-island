/* Music: which player to follow, volume of each app, synced lyrics and the colour of the cover. */

Object.assign(P, {
  mixer: '<path d="M6 4v8M6 16v4M12 4v3M12 11v9M18 4v10M18 18v2"/><circle cx="6" cy="14" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="18" cy="16" r="2"/>',
  /* held by who sings, so it is not taken for the one that mutes the microphone */
  lyrics: '<circle cx="15.500" cy="8.500" r="4.500"/><path d="M11.100 7.600 4.200 17.600l2.200 2.200 10-6.900M12.300 5.300l6.400 6.400"/>'
});

/* ---------- colour of the cover ---------- */
let tone = null;
function paintTone() {
  const color = (cfg.cover && tone) || fromHex(cfg.acc), on = groundInUse();
  const fill = on.color(color);
  for (const [name, value] of [['--art', toHex(fill)], ['--art-ink', toHex(on.line(color))], ['--art-on', writtenOn(fill)]]) dock.style.setProperty(name, value);
}
/* the strongest colour; greyscale covers keep the one of the island */
function toneOf(px) {
  const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]], max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (px[i + 3] < 128 || d < 30) continue;
    const h = (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6;
    const w = (d / max) * (max / 255), bin = bins[Math.floor(h * 4) % 24];
    bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w;
  }
  const best = bins.sort((a, b) => b[3] - a[3])[0];
  if (best[3] < px.length / 4 * 0.02) return null;
  return best.slice(0, 3).map(v => v / best[3] / 255);
}
function readTone(src) {
  tone = null; paintTone();
  if (!src) return;
  const img = new Image();
  img.onload = () => {
    if (art !== src) return;
    const g = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d');
    g.drawImage(img, 0, 0, 32, 32);
    tone = toneOf(g.getImageData(0, 0, 32, 32).data); paintTone();
  };
  img.src = src;
}
listen('art', a => { art = a?.startsWith('data:image/') ? a : null; readTone(art); if (sys) draw() });

/* ---------- lyrics (LRCLIB, only after the user turns them on) ---------- */
let song = { key: '', lines: null, state: '' };
/* the native side tells the position only when it jumps: in between, it is counted here */
let heardAt = Date.now(), heardLast = '';
function heard(m) { const now = m ? `${m.title} ${m.position} ${m.playing}` : ''; if (now !== heardLast) { heardLast = now; heardAt = Date.now() } }
function songTime() {
  const m = sys?.media;
  if (!m) return 0;
  return Math.min(m.duration || Infinity, m.position + (m.playing ? (Date.now() - heardAt) / 1000 : 0));
}
const parseLyrics = text => text.split('\n').flatMap(row => {
  const words = row.replace(/\[[^\]]*\]/g, '').trim();
  return [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map(m => [+m[1] * 60 + +m[2], words]);
}).sort((a, b) => a[0] - b[0]);
/* browsers report video titles: "Artist - Song (Official Video)" on the channel "ArtistVEVO" */
function songNames(m) {
  let artist = m.artist.replace(/\s*-\s*Topic$|VEVO$/i, '').trim();
  let title = m.title.replace(/\s*[([][^)\]]*(official|oficial|video|vídeo|audio|áudio|lyric|letra|remaster|hd|4k|clipe)[^)\]]*[)\]]/gi, '').trim();
  const split = title.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (split && /chrome|edge|firefox|brave|opera|308046/i.test(m.app)) [, artist, title] = split;
  return { artist, title };
}
/* called while drawing the player, so the words are asked for as soon as it opens or they are turned on */
async function loadLyrics() {
  const m = sys?.media;
  if (!cfg.lyrics || S.exp !== 'music' || !m) return;
  const key = `${m.title}\n${m.artist}`;
  if (song.key === key) return;
  song = { key, lines: null, state: 'loading' };
  const mine = song, { artist, title } = songNames(m);
  try {
    const found = await getJson(`https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`);
    const synced = found.filter(f => f.syncedLyrics && (!m.duration || Math.abs(f.duration - m.duration) <= 8))
      .sort((a, b) => Math.abs(a.duration - m.duration) - Math.abs(b.duration - m.duration))[0];
    mine.lines = synced ? parseLyrics(synced.syncedLyrics) : null;
    mine.state = synced ? 'ready' : 'none';
  } catch {
    mine.state = 'error';
    setTimeout(() => { if (song === mine) song = { key: '', lines: null, state: '' } }, 30000);
  }
  draw();
}
values.ly = offset => {
  const lines = song.lines ?? [], t = songTime() + 0.2;
  let i = -1;
  while (i + 1 < lines.length && lines[i + 1][0] <= t) i++;
  return lines[i + +offset]?.[1] || (+offset ? '' : '♪');
};
setInterval(() => { if (view?.querySelector('.lyrics')) paint() }, 200);
const lyrics = () => S.askLyrics ? `<div class="row"><span class="g wrap">${tr('music.lyrics_are_sent')}</span><button class="p a" style="flex:none" data-do="lyricsok">${tr('common.enable')}</button></div>`
  : !cfg.lyrics ? '' : song.state === 'ready' ? `<div class="lyrics">${[-2, -1, 0, 1, 2].map(line => `<p${line ? '' : ' class="on"'} data-t="ly:${line}"></p>`).join('')}</div>`
    : `<div class="hint" style="text-align:center">${{ none: tr('music.no_lyrics'), error: tr('music.lyrics_failed') }[song.state] ?? tr('music.lyrics_loading')}</div>`;

/* ---------- the open player ---------- */
/* also of the player of videos (video.js) */
const playersChoice = media => sys.players?.length > 1 ? `<div class="seg players">${sys.players.map((player, i) => `<button data-do="player:${i}" aria-pressed="${player.id === media.app}">${esc(player.name)}</button>`).join('')}</div>` : '';
const playedBar = ({ duration }, name) => duration > 0 ? `<div class="r" style="margin:12px 0 4px"><small>${T('mt')}</small>${rng('seek', name, Math.round(duration), '--fc:var(--accink)')}<small>${T('ml')}</small></div>` : '';
V['x-music'] = () => {
  const m = sys?.media;
  if (!m) return note(I('music'), tr('music.nothing'), tr('music.press_play'), bt('mixer', 'mixer', tr('mixer.title'), 'n') + hub(), 380);
  // The words of a film are not looked for, nor is its name sent to who keeps lyrics.
  if (isVideo(m)) return videoPlayer(m);
  loadLyrics();
  const words = lyrics();
  return `<div class="x${words ? ' halves' : ''}" style="--w:${words ? 760 : 400}px"><div><div class="r">${coverWithSource()}<div class="g"><b>${esc(m.title)}</b><small>${esc(m.artist)}</small></div>${eq()}${hub()}</div>
    ${playersChoice(m)}${playedBar(m, tr('music.position'))}
    <div class="r" style="justify-content:center;margin-top:6px">${bt('lyrics', 'lyrics', tr('music.lyrics'), cfg.lyrics ? 'lit' : 'n')}${bt('cmd:prev', 'prev', tr('music.previous'), 'n', 1)}${bt('cmd:toggle', m.playing ? 'pause' : 'play', m.playing ? tr('common.pause') : tr('music.play'), 'on', 1)}${bt('cmd:next', 'next', tr('music.next'), 'n', 1)}${bt('mixer', 'mixer', tr('mixer.title'), 'n')}</div>
    </div>${words ? `<div class="side">${words}</div>` : ''}</div>`;
};

/* ---------- volume of each app ---------- */
/* Windows' own sounds are not an app */
const soundName = name => name === '@windows' ? tr('mixer.windows') : esc(name);
const appOf = name => sys?.apps?.find(a => a.name === name);
ranges.mix = e => { const a = appOf(e.dataset.app); return !a || a.muted ? 0 : a.volume };
values.mix = name => { const a = appOf(name); return !a ? '' : a.muted ? tr('common.muted') : a.volume + '%' };
V['x-mixer'] = () => `<div class="x" style="--w:420px"><div class="r"><b class="g">${tr('mixer.title')}</b>${hub()}</div><div class="pane list">${outputCard()}
  <div class="row">${bt('cmd:mute', sys?.muted ? 'mute' : 'vol', tr('mixer.mute_all'), 'n sm')}<span class="who">${tr('mixer.everything')}</span>${rng('vol', tr('mixer.overall'))}<span class="lvl">${T('vol')}</span></div>
  ${(sys?.apps ?? []).map((a, i) => `<div class="row">${bt('appmute:' + i, a.muted ? 'mute' : 'vol', a.muted ? tr('common.unmute') : tr('common.mute'), 'n sm')}<span class="who">${soundName(a.name)}</span><input type="range" min="0" max="100" data-in="mix" data-app="${esc(a.name)}" aria-label="${tr('mixer.of', { app: soundName(a.name) })}"><span class="lvl">${T('mix:' + esc(a.name))}</span></div>`).join('') || `<div class="zone">${tr('mixer.empty')}</div>`}</div></div>`;
document.addEventListener('input', e => { if (e.target.dataset.in === 'mix') control('app_volume', [e.target.dataset.app, +e.target.value]) });

Object.assign(A, {
  // Choosing the one already in use hands the choice back to Windows.
  player(i) { const p = sys.players[i]; S.player = S.player === p.id ? null : p.id; control('player', S.player) },
  lyrics() { if (cfg.lyrics) cfg.lyrics = false; else if (cfg.lyricsOk) cfg.lyrics = true; else S.askLyrics = !S.askLyrics; store('cfg', cfg) },
  lyricsok() { cfg.lyrics = cfg.lyricsOk = true; S.askLyrics = false; store('cfg', cfg) },
  mixer() { S.exp = 'mixer'; closeOutputs(); readOutputs() }, appmute(i) { control('app_mute', sys.apps[i].name) }
});
