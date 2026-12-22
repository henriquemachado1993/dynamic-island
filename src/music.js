/* Music: which player to follow, volume of each app, synced lyrics and the colour of the cover. */

Object.assign(P, {
  mixer: '<path d="M6 4v8M6 16v4M12 4v3M12 11v9M18 4v10M18 18v2"/><circle cx="6" cy="14" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="18" cy="16" r="2"/>',
  lyrics: '<path d="M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5"/>'
});

/* ---------- colour of the cover ---------- */
let tone = null;
const paintTone = () => dock.style.setProperty('--art', (cfg.cover && tone) || cfg.acc);
/* the strongest colour, lifted enough to read on black; greyscale covers keep the accent */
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
  let c = best.slice(0, 3).map(v => v / best[3] / 255);
  const light = c => { const [r, g, b] = c.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b };
  for (let i = 0; i < 20 && light(c) < 0.2; i++) c = c.map(v => v + (1 - v) * 0.12);
  return `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`;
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
let heardAt = Date.now(), heardPos = -1;
function heard(m) { if (m && m.position !== heardPos) { heardPos = m.position; heardAt = Date.now() } }
const songTime = () => sys?.media ? sys.media.position + (sys.media.playing ? Math.min(3, (Date.now() - heardAt) / 1000) : 0) : 0;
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
const lyrics = () => S.askLyrics ? '<div class="row" style="margin-top:12px"><span class="g wrap">Para buscar a letra, o título e o artista são enviados ao LRCLIB.</span><button class="p a" style="flex:none" data-do="lyricsok">Ativar</button></div>'
  : !cfg.lyrics ? '' : song.state === 'ready' ? `<div class="lyrics"><p data-t="ly:-1"></p><p class="on" data-t="ly:0"></p><p data-t="ly:1"></p></div>`
    : `<div class="hint" style="text-align:center;margin-top:10px">${{ none: 'Sem letra sincronizada para esta música.', error: 'Não consegui buscar a letra agora.' }[song.state] ?? 'Buscando a letra...'}</div>`;

/* ---------- the open player ---------- */
V['x-music'] = () => {
  const m = sys?.media, many = sys?.players ?? [];
  if (!m) return note(I('music'), 'Nada tocando', 'Dê play em qualquer app', bt('mixer', 'mixer', 'Volume por app', 'n') + hub(), 380);
  return `<div class="x"><div class="r">${cover()}<div class="g"><b>${esc(m.title)}</b><small>${esc(m.artist)}</small></div>${eq()}${hub()}</div>
    ${many.length > 1 ? `<div class="seg players">${many.map((p, i) => `<button data-do="player:${i}" aria-pressed="${p.id === m.app}">${esc(p.name)}</button>`).join('')}</div>` : ''}
    ${m.duration > 0 ? `<div class="r" style="margin:12px 0 4px"><small>${T('mt')}</small>${rng('seek', 'Posição da música', Math.round(m.duration), '--fc:var(--acc)')}<small>${T('ml')}</small></div>` : ''}
    <div class="r" style="justify-content:center;margin-top:6px">${bt('lyrics', 'lyrics', 'Letra', cfg.lyrics ? 'lit' : 'n')}${bt('cmd:prev', 'prev', 'Anterior', 'n', 1)}${bt('cmd:toggle', m.playing ? 'pause' : 'play', m.playing ? 'Pausar' : 'Tocar', 'on', 1)}${bt('cmd:next', 'next', 'Próxima', 'n', 1)}${bt('mixer', 'mixer', 'Volume por app', 'n')}</div>
    ${lyrics()}</div>`;
};

/* ---------- volume of each app ---------- */
const appOf = name => sys?.apps?.find(a => a.name === name);
ranges.mix = e => { const a = appOf(e.dataset.app); return !a || a.muted ? 0 : a.volume };
values.mix = name => { const a = appOf(name); return !a ? '' : a.muted ? 'Mudo' : a.volume + '%' };
V['x-mixer'] = () => `<div class="x" style="--w:420px"><div class="r"><b class="g">Volume por app</b>${hub()}</div><div class="pane list">
  <div class="row">${bt('cmd:mute', sys?.muted ? 'mute' : 'vol', 'Silenciar tudo', 'n sm')}<span class="who">Geral</span>${rng('vol', 'Volume geral')}<span class="lvl">${T('vol')}</span></div>
  ${(sys?.apps ?? []).map((a, i) => `<div class="row">${bt('appmute:' + i, a.muted ? 'mute' : 'vol', a.muted ? 'Ativar som' : 'Silenciar', 'n sm')}<span class="who">${esc(a.name)}</span><input type="range" min="0" max="100" data-in="mix" data-app="${esc(a.name)}" aria-label="Volume de ${esc(a.name)}"><span class="lvl">${T('mix:' + esc(a.name))}</span></div>`).join('') || '<div class="zone">Os apps com som aberto aparecem aqui</div>'}</div></div>`;
document.addEventListener('input', e => { if (e.target.dataset.in === 'mix') control('app_volume', [e.target.dataset.app, +e.target.value]) });

Object.assign(A, {
  // Choosing the one already in use hands the choice back to Windows.
  player(i) { const p = sys.players[i]; S.player = S.player === p.id ? null : p.id; control('player', S.player) },
  lyrics() { if (cfg.lyrics) cfg.lyrics = false; else if (cfg.lyricsOk) cfg.lyrics = true; else S.askLyrics = !S.askLyrics; store('cfg', cfg) },
  lyricsok() { cfg.lyrics = cfg.lyricsOk = true; S.askLyrics = false; store('cfg', cfg) },
  mixer() { S.exp = 'mixer' }, appmute(i) { control('app_mute', sys.apps[i].name) }
});
