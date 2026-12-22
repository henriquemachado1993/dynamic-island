const T_ = window.__TAURI__;
const invoke = (c, a) => T_.core.invoke(c, a).catch(e => console.error(c, e));
const listen = (e, f) => T_.event.listen(e, x => f(x.payload));
const control = (d, v) => invoke('control', { cmd: v === undefined ? { do: d } : { do: d, v } });

const P = {
  play: '<path d="M7 4.5v15l12-7.500z"/>', pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>', prev: '<path d="M18 5v14L8 12zM6 5v14"/>', next: '<path d="M6 5v14l10-7zM18 5v14"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>', timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 1.500M9.500 2.500h5"/>',
  vol: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  out: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.500" width="4.500" height="7" rx="2"/><rect x="16.500" y="13.500" width="4.500" height="7" rx="2"/>',
  bolt: '<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/>', down: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', grid: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', micx: '<path d="M9 6a3 3 0 0 1 6 0v5M9 10v1a3 3 0 0 0 4 2.800M5.500 11.500A6.500 6.500 0 0 0 15 17.300M12 18v3M4 4l16 16"/>',
  cam: '<rect x="3" y="7" width="12" height="10" rx="2.500"/><path d="M15 11l6-3v8l-6-3z"/>', batt: '<rect x="3" y="8" width="16" height="9" rx="2.500"/><path d="M21.500 11v3M6.500 11v3"/>',
  ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', fold: '<path d="M3 6h6l2 2.500h10V19H3z"/>',
  caps: '<path d="M12 4l7.500 8H15v4H9v-4H4.500zM9 20h6"/>'
};
const I = (n, f) => `<svg class="i${f ? ' f' : ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const $ = q => document.querySelector(q);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const p2 = n => String(n).padStart(2, '0');
const fmt = s => { s = Math.max(0, Math.floor(s)); return `${s >= 3600 ? Math.floor(s / 3600) + ':' + p2(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${p2(s % 60)}` };
const now = parts => dateText(new Date(), parts);
const hm = () => now({ hour: '2-digit', minute: '2-digit' });
const base = p => p.split(/[\\/]/).pop();
const ext = n => (n.includes('.') ? n.split('.').pop() : '').toUpperCase().slice(0, 4);
const tint = n => ({ PDF: '#c8402f', PNG: '#23867a', JPG: '#23867a', JPEG: '#23867a', XLSX: '#2f7d46', CSV: '#2f7d46', DOCX: '#2b62b8', MP4: '#a34a78', MP3: '#a34a78', ZIP: '#a8752a' })[ext(n)] ?? '#4b626d';
const load = (k, d) => { try { return JSON.parse(localStorage[k]) ?? d } catch { return d } };
const store = (k, v) => { localStorage[k] = JSON.stringify(v) };

const isl = $('#isl'), dock = $('#dock'), bub = $('#bub');
const cfg = { pos: 'top', side: 'center', gamemode: true, playbreak: '0', power: false, poweraway: '10', ping: false, shape: 'pill', mon: 'main', size: '1', sound: true, acc: '#ff8a66', hide: false, cover: true, forecast: true, agents: [], keys: { mods: 9, code: 73, label: 'Alt + Win + I' }, off: [], tabs: [], hidden: [], github: false, remindsound: true, motion: '30', quiet: { on: false, from: 22, to: 7 }, chats: { on: false, muted: [] }, chatprivacy: 'sender', lang: 'auto', ...load('cfg', {}) };
let weather = null, usage = null, warned = 0, sys = null, art = null, shelf = load('shelf', []), auto = false;
const S = { exp: null, note: null, drop: false, tab: 'now', first: null };

/* activities: whatever started last is in front, a second one becomes the bubble */
const running = () => ({ remind: insistentReminders().length > 0, timer: timers.length > 0, watch: !!watch?.start, agent: !!frontAgent(), music: !!sys?.media?.playing, down: !!sys?.downloading?.length, pull: !!pullInFront(), cam: !!sys?.cam_app, mic: !!sys?.mic_app && !sys.cam_app });
const ORDER = ['remind', 'timer', 'watch', 'agent', 'music', 'down', 'pull', 'cam', 'mic'], AMBIENT = ['cam', 'mic'];
/* starts by itself, so it never takes the front from what the user started */
const MODEST = ['pull'];
/* waits for an answer, so it never leaves the island by itself */
const INSISTENT = ['remind'];
/* swiped away by the user: out of the front until they start again */
const gone = new Set();
const act = all => {
  const on = running(), list = ORDER.filter(k => on[k] && (all || !gone.has(k)));
  return S.first && list.includes(S.first) ? [S.first, ...list.filter(k => k !== S.first)] : list;
};
// Camera and microphone are ambient: they never take the front, and never drop out of sight either.
const besides = list => { const others = list.slice(1); return others.find(k => INSISTENT.includes(k)) ?? others.find(k => AMBIENT.includes(k)) ?? others[0] };
const seenAt = {};
function arrivals() {
  const on = running();
  for (const k of ORDER.filter(k => !AMBIENT.includes(k))) {
    if (!on[k]) continue;
    // A short gap, such as between two songs, is not a new start.
    if (!(Date.now() - seenAt[k] < 4000)) { if (!MODEST.includes(k)) S.first = k; gone.delete(k) }
    seenAt[k] = Date.now();
  }
}
let bubbleHtml = '';
function bubble() {
  const second = !S.note && !S.drop && !S.exp && besides(act());
  const look = !second ? 'off' : second === 'music' ? 'music' : '';
  if (look !== bub.className) { bub.className = look; areaChanges() }
  const h = second ? summary[second]()[0] : '';
  if (second && h !== bubbleHtml) bub.innerHTML = bubbleHtml = h;
}

const lead = () => usage?.limits[0];
/* the CLI answers in English */
const label = l => l.replace('Current session', tr('usage.session')).replace('Current week', tr('usage.week')).replace('all models', tr('usage.all_models'));
const level = p => p >= 95 ? '#ff5a4d' : p >= 80 ? '#ffb02e' : 'var(--acc)';
const mark = () => brandLogo('claude', 'inline');
const askUsage = () => invoke('claude_limits', { wanted: agentsOn() });

const cover = small => art ? `<img class="art${small ? ' s' : ''}" src="${esc(art)}" alt="">` : `<span class="art${small ? ' s' : ''}">${I('music')}</span>`;
const eq = () => `<span class="eq${sys?.media?.playing ? '' : ' off'}"><i></i><i></i><i></i><i></i></span>`;
const rings = {};
const ring = (id, l) => `<svg class="ring${l ? ' l' : ''}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="10" stroke-dasharray="62.8" data-ring="${id}"/></svg>`;
const T = k => `<span class="num" data-t="${k}"></span>`;
const bt = (d, i, l, c = '', f) => `<button class="b ${c}" data-do="${d}" aria-label="${l}" title="${l}">${I(i, f)}</button>`;
const hub = () => bt('hub', 'grid', tr('island.hub'), 'n');
const rng = (k, l, max = 100, style = '') => `<input type="range" min="0" max="${max}" data-in="${k}" aria-label="${l}" style="${style}">`;
const C = h => `<button class="c" data-do="open" aria-label="${tr('island.open')}">${h}</button>`;
const note = (icon, title, sub, right = '', w = 340) => `<div class="x r note" style="--w:${w}px;padding:12px 16px 12px 12px"><span class="b" style="color:var(--acc)">${icon}</span><div class="g"><b>${title}</b><small>${sub}</small></div>${right}</div>`;

const mb = bytes => oneDecimal(bytes / 1048576) + ' MB';

const values = {
  hm, mt: () => fmt(songTime()), ml: () => '-' + fmt((sys?.media?.duration ?? 0) - songTime()),
  vol: () => sys?.muted ? tr('common.muted') : (sys?.volume ?? 0) + '%', cpu: () => (sys?.cpu ?? 0) + '%', ram: () => (sys?.ram ?? 0) + '%',
  bat: () => sys?.battery == null ? '' : sys.battery + '%', dl: () => mb((sys?.downloading ?? []).reduce((sum, d) => sum + d[1], 0))
};
const bars = { cpu: () => sys?.cpu ?? 0, ram: () => sys?.ram ?? 0 };
const ranges = { vol: () => sys?.muted ? 0 : sys?.volume ?? 0, seek: () => songTime() };

const V = {
  idle: () => C(`${weather ? `${I(sky(weather.current.weather_code, weather.current.is_day)[0])}${deg(weather.current.temperature_2m)}<span style="width:8px"></span>` : ''}${lead() ? `${mark()}<span style="color:${level(lead().percent)}">${lead().percent}%</span>` : sys?.battery != null ? `${I(sys.charging ? 'bolt' : 'batt')}<span${sys.battery <= 20 && !sys.charging ? ' style="color:#ff5a4d"' : ''}>${T('bat')}</span>` : ''}<span class="sp"></span>${T('hm')}`),
  sliver: () => `<button class="sliver" data-do="hub" aria-label="${tr('island.hub')}"></button>`,
  'c-music': () => C(`${coverWithSource(1)}<span class="sp"></span><span class="sp"></span>${eq()}`),
  'c-down': () => C(`${I('down')}<span class="sp"></span>${T('dl')}`),
  'x-down': () => {
    const all = sys?.downloading ?? [];
    if (all.length < 2) return note(I('down'), esc(all[0]?.[0] ?? tr('download.none')), all.length ? tr('download.received', { size: T('dl') }) : '', hub());
    return `<div class="x"><div class="r"><div class="g"><b>${tr('download.count', { n: all.length })}</b><small>${tr('download.received', { size: T('dl') })}</small></div>${hub()}</div><div class="pane" style="height:auto;margin-top:12px">${all.map(([name, size]) => `<div class="row">${I('down')}<span class="g">${esc(name)}</span><small>${mb(size)}</small></div>`).join('')}</div></div>`;
  },
  vol: () => `<div class="r" style="padding:4px 18px 4px 4px;width:320px">${bt('cmd:mute', sys?.muted ? 'mute' : 'vol', sys?.muted ? tr('common.unmute') : tr('common.mute'), 'n')}${rng('vol', tr('common.volume'))}<span style="width:44px;text-align:right">${T('vol')}</span></div>`,
  caps: () => `<div class="c" style="padding:0 16px 0 12px">${I('caps')}${tr(sys?.caps ? 'caps.on' : 'caps.off')}</div>`,
  drop: () => `<div class="x" style="--w:340px;padding:12px"><div class="zone" style="min-height:110px;border-color:var(--acc);color:#fff">${tr('shelf.drop')}</div></div>`,
  'x-hub': () => `<div class="x" style="--w:${tabWidth()}px"><div class="tabs" role="tablist">${orderedTabs().map(([k, i]) => `<button role="tab" aria-selected="${S.tab === k}" data-do="tab:${k}" title="${tr('tab.' + k)}" aria-label="${tr('tab.' + k)}">${I(i)}${tabBadge(k)}</button>`).join('')}</div><div class="pane">${H[S.tab]()}</div></div>`
};

/* notices: what each one says, given its data. Closed, the island becomes the notice; open, it shows as a strip */
const N = {
  charge: () => [I('bolt', 1), sys.charging ? tr('battery.charging') : tr('battery.on_battery'), tr('battery.computer'), `<span class="pct">${T('bat')}</span>`],
  battery: d => [I('batt'), tr('battery.low'), d.step > 1 ? tr('battery.plug_now') : tr('battery.plug'), `<span class="pct" style="color:#ff5a4d">${T('bat')}</span>`],
  output: () => [I('out'), tr('sound.output'), esc(sys?.output ?? ''), '', 360],
  limit: d => [I('gauge'), tr('usage.warning', d), esc(d.reset ? tr('usage.warning_reset', { limit: label(d.label), when: d.reset }) : label(d.label)), '', 400],
  copied: d => [I('ok'), tr('clip.copied'), esc(d.text)],
  downloaded: ({ paths }) => paths.length > 1
    ? [I('ok'), tr('download.done_count', { n: paths.length }), esc(paths.map(base).join(', ')), `<button class="p" style="flex:none" data-do="see_done">${tr('common.view')}</button>`, 400]
    : [I('ok'), tr('download.done'), esc(base(paths[0])), `${bt('open_done', 'down', tr('download.open'), 'sm')}${bt('reveal_done', 'fold', tr('download.reveal'), 'sm')}`, 400]
};
const strips = {
  vol: () => [I(sys?.muted ? 'mute' : 'vol'), tr('common.volume'), '', `<span class="pct">${T('vol')}</span>`],
  caps: () => [I('caps'), tr(sys?.caps ? 'caps.on' : 'caps.off'), '']
};

const summary = {
  music: () => [cover(1), esc(sys.media.title), eq()],
  down: () => [I('down'), sys.downloading.length > 1 ? tr('download.count', { n: sys.downloading.length }) : esc(sys.downloading[0][0]), T('dl')]
};
const seg = (key, options) => `<div class="seg">${options.map(([v, l]) => key === 'acc'
  ? `<button class="sw" style="--k:${v}" data-do="set:acc=${v}" aria-pressed="${cfg.acc === v}" aria-label="${l}" title="${l}"></button>`
  : `<button data-do="set:${key}=${v}" aria-pressed="${cfg[key] === v}">${l}</button>`).join('')}</div>`;
const toggle = (label, on, act) => line(label, `<button class="tog" role="switch" aria-checked="${!!on}" data-do="${act}" aria-label="${label}"></button>`);
const line = (label, control) => `<div class="row"><span class="g">${label}</span>${control}</div>`;

const H = {
  now: () => {
    const list = act(true), paused = sys?.media && !sys.media.playing;
    const use = lead() ? `<button class="row" data-do="usage">${mark()}<span class="g">${esc(label(lead().label))}</span>${lead().percent}%</button>` : '';
    return `<div class="r" style="padding:2px 6px 4px"><div class="g"><span class="big">${T('hm')}</span><button class="date" data-do="cal" aria-expanded="${showCal}">${now({ weekday: 'long', day: 'numeric', month: 'long' })}</button></div>${weather ? `<button class="wnow" data-do="tab:weather"><span>${I(sky(weather.current.weather_code, weather.current.is_day)[0])}${deg(weather.current.temperature_2m)}</span><small>${sky(weather.current.weather_code)[1]}</small></button>` : tabOn('weather') ? `<button class="hint" data-do="tab:weather">${tr('now.enable_weather')}</button>` : ''}</div>
    ${showCal ? calendar() : `${askLine()}${actions()}
    ${switchRows()}
    ${gameRow()}
    ${use}
    ${list.map(k => { const [a, b, c] = summary[k](); return `<button class="row" data-do="show:${k}">${a}<span class="g">${b}</span>${c}</button>` }).join('')}
    ${paused ? `<button class="row" data-do="show:music">${cover(1)}<span class="g">${esc(sys.media.title)}</span>${tr('now.paused')}</button>` : ''}`}`;
  },
  claude: () => {
    if (!usage) return `<div class="zone">${tr('usage.loading')}</div>`;
    if (usage.error) return `<div class="zone">${{
      no_cli: tr('usage.no_cli'),
      login: tr('usage.login'),
      failed: tr('usage.failed')
    }[usage.error]}</div><button class="row" data-do="refresh"><span class="g">${tr('common.retry')}</span></button>`;
    return usage.limits.map(l => `<div class="row limit"><div class="r"><span class="g">${esc(label(l.label))}</span><b>${l.percent}%</b></div><div class="track"><i style="width:${l.percent}%;background:${level(l.percent)}"></i></div>${l.reset ? `<small>${tr('usage.resets', { when: esc(l.reset) })}</small>` : ''}</div>`).join('')
      + `<button class="p flat" data-do="refresh">${tr('usage.refresh')}</button>`;
  },
  sys: () => `<div class="card">${[['cpu', 'CPU'], ['ram', tr('system.memory')]].map(([k, l]) => `<div class="row"><span class="k">${l}</span><div class="track"><i data-w="${k}"></i></div><span style="width:44px;text-align:right">${T(k)}</span></div>`).join('')}${graphicsRows()}
    <div class="row">${bt('cmd:mute', sys?.muted ? 'mute' : 'vol', tr('common.mute'), 'n sm')}${rng('vol', tr('common.volume'))}<span style="width:44px;text-align:right">${T('vol')}</span></div>
    <div class="row">${I('out')}<span class="g">${esc(sys?.output || tr('sound.no_output'))}</span></div>
    ${sys?.battery != null ? `<div class="row">${I('bolt')}<span class="g">${tr(sys.charging ? 'battery.name_charging' : 'battery.name')}</span>${T('bat')}</div>` : ''}`,
};

/* rendering: a new view cross-fades in while the island springs to its size */
const key = () => S.drop ? 'drop' : S.exp ? 'x-' + S.exp : S.note ? S.note.k : (act()[0] ? 'c-' + act()[0] : cfg.hide ? 'sliver' : 'idle');
let last, html, view, tm, away;
const each = (q, f) => document.querySelectorAll(q).forEach(f);
function paint() {
  each('[data-t]', e => { const [k, ...of] = e.dataset.t.split(':'), v = values[k](of.join(':')); if (e.textContent !== v) e.textContent = v });
  each('[data-w]', e => e.style.width = bars[e.dataset.w]() + '%');
  each('[data-ring]', e => e.style.strokeDashoffset = 62.8 * (1 - rings.timer(e.dataset.ring)));
  each('[data-in]', e => {
    const v = Math.round(ranges[e.dataset.in](e));
    if (!e.matches(':active') && +e.value !== v) e.value = v;
    e.style.setProperty('--v', e.value / e.max * 100 + '%');
  });
}
function fit() {
  const w = view.offsetWidth, h = view.offsetHeight + (strip.hidden ? 0 : strip.offsetHeight);
  isl.style.width = w + 'px'; isl.style.height = h + 'px';
  isl.style.borderRadius = cornerRadius(h);
  isl.classList.toggle('small', h <= 40);
  areaChanges();
}
/* with the island open a notice gets its own strip, so nothing being used or typed is replaced */
const strip = document.createElement('div');
strip.className = 'strip'; strip.hidden = true; strip.setAttribute('role', 'status');
isl.append(strip);
let stripHtml = '';
function drawStrip() {
  const n = S.exp && !S.drop ? S.note : null;
  let h = '';
  if (n) { const [icon, title, sub, right = ''] = (strips[n.k] ?? N[n.k])(n.data); h = `${icon}<b>${title}</b><small>${sub}</small>${right}` }
  if (h === stripHtml) return false;
  stripHtml = h;
  if (h) strip.innerHTML = h;
  strip.hidden = !h; strip.dataset.kind = n?.k ?? '';
  isl.classList.toggle('noted', !!h);
  return true;
}
function draw() {
  leaveKeys();
  document.body.classList.toggle('keys', !!S.keys);
  const held = S.keys ? holdFocus() : null, before = view;
  arrivals();
  bubble();
  const moved = drawStrip();
  let places = null;
  const k = key(); isl.dataset.tone = toneOfIsland(k);
  const h = V[k] ? V[k]() : note(...N[k](S.note.data));
  if (k !== last) {
    if (view) { const old = view; old.classList.add('out'); old.inert = true; setTimeout(() => old.remove(), 200) }
    view = document.createElement('div'); view.className = `view in${k.endsWith('-music') ? ' music' : ''}`; view.innerHTML = h; isl.append(view);
    void view.offsetWidth; view.classList.remove('in');
  } else if (h !== html && !view.querySelector('input:active, [data-text]:focus')) {
    places = shownPage === pageInView() ? holdScroll(view) : null;
    view.innerHTML = h;
  } else { paint(); if (moved) { fit(); edges() } return }
  last = k; html = h;
  isl.classList.toggle('drop', S.drop);
  paint(); fit(); restoreScroll(view, places); edges();
  const pane = view.querySelector('.pane');
  if (pane && shownPage !== pageInView()) pane.classList.add('enter');
  shownPage = pageInView();
  if (S.keys) restoreFocus(held, before !== view);
}
/* what is open inside a tab: another page comes in from its top */
const PAGE_INSIDE = { set: () => S.sub };
const pageInView = () => `${S.tab}/${PAGE_INSIDE[S.tab]?.() ?? ''}`;
let shownPage = null;
function edges() {
  const p = view?.querySelector('.pane');
  p?.classList.toggle('more', p.scrollHeight - p.scrollTop - p.clientHeight > 4);
}
document.addEventListener('scroll', edges, true);
const arm = ms => { clearTimeout(tm); if (ms) tm = setTimeout(() => { next(); draw() }, ms) };
/* Notices with a rank wait their turn, highest first. The rest answer something just done, like a
   volume key: they show at once, are never kept for later, and hand the place back afterwards. */
const RANK = { ask: 4, tdone: 3, attention: 2, agentdone: 2, battery: 2, limit: 2, message: 2, review: 2, cifailed: 2, mention: 2, failed: 1, zipped: 1, bt: 1, rain: 1, downloaded: 1 };
/* two of these are two things to know about, so they queue */
const EACH_COUNTS = new Set(['tdone', 'bt', 'ask', 'agentdone', 'cifailed']);
let waiting = [];
/* time only runs while the notice can be seen */
const show = n => { S.note = n; arm(S.drop || holdsNotices() ? 0 : n?.ms) };
const next = () => show(waiting.shift() ?? null);
function wait(n, first) {
  const rank = RANK[n.k], i = waiting.findIndex(w => first ? RANK[w.k] <= rank : RANK[w.k] < rank);
  waiting.splice(i < 0 ? waiting.length : i, 0, n);
}
function flash(k, ms = 2600, data = {}) {
  if (!allowed(k) || (holdsNotices() && !RANK[k])) return;
  if (holdsNotices()) countMissed(k);
  const n = { k, ms, data }, cur = S.note, rank = RANK[k] ?? 0;
  if (rank) {
    // One notice per kind: finished downloads add up, anything else is replaced by the newer one.
    const same = EACH_COUNTS.has(k) ? null : cur?.k === k ? cur : waiting.find(w => w.k === k);
    if (same) {
      if (k === 'downloaded') data = { paths: [...data.paths, ...same.data.paths.filter(p => !data.paths.includes(p))] };
      same.data = data;
      if (same === cur) show(cur);
      return draw();
    }
    if (cur && rank <= (RANK[cur.k] ?? Infinity)) { wait(n); return }
  }
  if (cur && RANK[cur.k]) wait(cur, true);
  show(n);
  draw();
}
/* what else happens when the user sends a notice away */
const SENT_AWAY = { tdone: () => invoke('alarm', { on: false }) };
function dismiss() { SENT_AWAY[S.note?.k]?.(S.note); next() }
const close = () => { S.exp = null; draw() };
const keep = p => { shelf = [p, ...shelf.filter(x => x !== p)].slice(0, 20); store('shelf', shelf) };

function apply() {
  document.documentElement.style.setProperty('--acc', cfg.acc);
  dock.className = `${cfg.pos} ${cfg.side} ${cfg.shape}`; dock.style.setProperty('--s', cfg.size);
  store('cfg', cfg); paintTone(); applyLanguage(); applyMotion();
  if (view) fit();
}

const A = {
  open() { S.exp = act()[0] ?? 'hub'; S.tid = null; S.tab = 'now' }, hub() { S.exp = 'hub'; S.tab = 'now' }, show(k) { S.exp = k; S.tid = null }, tab(k) { S.tab = k; S.sub = ''; places = null; query = ''; S.picking = false; month = 0; showCal = false; if (k === 'claude') askUsage(); if (k === 'weather' && weatherBlocked()) loadWeather() }, refresh() { usage = null; askUsage() },
  next() { S.first = besides(act()) ?? null }, cmd(c) { control(c) },
  open_done() { invoke('open_path', { path: S.note.data.paths[0] }); next() }, reveal_done() { invoke('reveal_path', { path: S.note.data.paths[0] }); next() },
  see_done() { S.exp = 'hub'; A.tab('shelf'); next() },
  set(a) { const i = a.indexOf('='); cfg[a.slice(0, i)] = a.slice(i + 1); apply(); if (a.startsWith('mon=')) place() },
  hide() { cfg.hide = !cfg.hide; apply() },
  async auto() { auto = await invoke('autostart', { set: !auto }) ?? auto; draw() },
  quit() { invoke('quit') }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (!b) {
    const row = e.target.closest('[data-drag]');
    if (row?.dataset.drag === 'all') return;
    if (row) invoke('open_path', { path: shelf[row.dataset.drag] });
    else if (S.note && e.target.closest('.note, .strip')) { dismiss(); draw() }
    return;
  }
  const s = b.dataset.do, i = s.indexOf(':');
  A[i < 0 ? s : s.slice(0, i)](i < 0 ? undefined : s.slice(i + 1));
  draw();
});
/* dragging a shelf row hands the file to Windows so it can land in another app */
let press = null, draggingOut = 0;
document.addEventListener('pointerdown', e => {
  const row = !e.target.closest('button') && e.target.closest('[data-drag]');
  press = row ? { x: e.clientX, y: e.clientY, i: row.dataset.drag } : null;
});
document.addEventListener('pointermove', e => {
  if (press && e.buttons === 1 && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
    draggingOut = Date.now();
    invoke('drag_out', { paths: dragged(press.i) });
    press = null;
  }
});
document.addEventListener('input', e => {
  const k = e.target.dataset.in;
  if (k === 'vol') { control('volume', +e.target.value); if (S.note?.k === 'vol') arm(2200) }
  if (k) e.target.style.setProperty('--v', e.target.value / e.target.max * 100 + '%');
});
document.addEventListener('change', e => { if (e.target.dataset.in === 'seek') control('seek', +e.target.value) });
document.addEventListener('contextmenu', e => e.preventDefault());
isl.addEventListener('wheel', e => {
  if (e.target.closest(SCROLLING) || !sys || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
  sys.volume = Math.max(0, Math.min(100, sys.volume + (e.deltaY < 0 ? 2 : -2)));
  sys.muted = false;
  control('volume', sys.volume);
  if (showsVolume()) paint(); else flash('vol', 1800);
}, { passive: true });

// These already show the volume.
const showsVolume = () => S.exp === 'mixer' || (S.exp === 'hub' && S.tab === 'sys');
/* warns once at 20% and once at 10%; the charger starts it over */
let batteryWarned = 0;
function watchBattery() {
  if (sys.battery == null || sys.charging) { batteryWarned = 0; return }
  const step = sys.battery <= 10 ? 2 : sys.battery <= 20 ? 1 : 0;
  if (step > batteryWarned) { batteryWarned = step; flash('battery', 9000, { step }) }
}
listen('state', now => {
  const old = sys;
  sys = now;
  heard(now.media);
  if (S.exp === 'down' && old?.downloading.length && !now.downloading.length) S.exp = null;
  if (old) {
    watchBluetooth(old.bluetooth, now.bluetooth);
    if (old.output !== now.output && !showsVolume() && !sameNews(now.output)) { outputToldAt = Date.now(); flash('output') }
    else if ((old.volume !== now.volume || old.muted !== now.muted) && !showsVolume()) flash('vol', 1800);
    else if (old.caps !== now.caps) flash('caps', 1400);
    else if (old.charging !== now.charging && now.battery != null) flash('charge');
  }
  watchBattery(); watchControllers();
  loadLyrics();
  draw();
});
listen('claude', report => {
  // A reading already on its way when the agents were turned off.
  if (!agentsOn()) return;
  usage = report;
  // Warn once when the fullest limit passes 80% and again at 95%.
  const worst = [...report.limits].sort((x, y) => y.percent - x.percent)[0];
  const step = !worst ? 0 : worst.percent >= 95 ? 2 : worst.percent >= 80 ? 1 : 0;
  if (step > warned) flash('limit', 8000, worst);
  // Held back by quiet hours, it is still owed.
  if (worst && (step < warned || allowed('limit'))) warned = step;
  if (sys) draw();
});
// One height per bar, 0 to 100, from what is playing right now.
listen('levels', levels => each('.eq:not(.off)', eq => levels.forEach((v, i) => eq.children[i].style.transform = `scaleY(${0.2 + v * 0.008})`)));
listen('downloaded', path => { keep(path); flash('downloaded', 7000, { paths: [path] }) });
// A click elsewhere is someone working: it closes the island but does not eat a notice they may not have seen.
listen('outside', () => {
  if (S.note && !S.exp && !RANK[S.note.k]) next();
  S.lost = true; close(); S.lost = false;
});
listen('pointer', over => {
  clearTimeout(away);
  // One without a time limit waits for an answer.
  if (S.note?.ms && !S.drop && !S.exp && !typing()) arm(over ? 0 : 1600);
  if (!over) {
    if (S.exp) away = setTimeout(() => { if (!typing() && !S.keys) close() }, 8000);
  }
});
T_.webview.getCurrentWebview().onDragDropEvent(({ payload: p }) => {
  if (Date.now() - draggingOut < 1500) return;
  if (p.type === 'over') return;
  S.drop = p.type === 'enter';
  if (p.type === 'drop') { p.paths.forEach(keep); S.exp = 'hub'; S.tab = 'shelf' }
  // A notice hidden behind the drop area gets its full time again.
  arm(S.drop ? 0 : S.note?.ms);
  draw();
});
