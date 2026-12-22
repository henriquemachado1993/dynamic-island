/* Calendar, quick actions and typing. Extends the tables in app.js. */

Object.assign(P, {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  cloud: '<path d="M7 18.500a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 18.500z"/>',
  rain: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
  storm: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM13 15l-3 4h4l-3 4"/>',
  snow: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM8 19h.01M12 21h.01M16 19h.01"/>',
  fog: '<path d="M4 9h16M6 13h12M4 17h16"/>',
  note: '<path d="M5 4h14v10l-6 6H5zM13 20v-6h6M8.500 8.500h7M8.500 12h4"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/>',
  gear: '<path d="M10.4 5.3L10.5 2.8L13.5 2.8L13.6 5.3L15.7 6.1L17.5 4.5L19.5 6.5L17.9 8.3L18.7 10.4L21.2 10.5L21.2 13.5L18.7 13.6L17.9 15.7L19.5 17.5L17.5 19.5L15.7 17.9L13.6 18.7L13.5 21.2L10.5 21.2L10.4 18.7L8.3 17.9L6.5 19.5L4.5 17.5L6.1 15.7L5.3 13.6L2.8 13.5L2.8 10.5L5.3 10.4L6.1 8.3L4.5 6.5L6.5 4.5L8.3 6.1z"/><circle cx="12" cy="12" r="2.800"/>',
  tray: '<path d="M4 13l2.500-8h11L20 13v6H4zM4 13h5l1 2.500h4l1-2.500h5"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/>',
  shot: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16h.01M12 16h.01M15.500 16h.01"/>'
});

/* each tab and its symbol; the name comes from the text 'tab.<key>' */
const TABS = [['now', 'home'], ['weather', 'cloud'], ['focus', 'timer'], ['remind', 'bell'], ['notes', 'note'], ['claude', 'agent'], ['shelf', 'tray'], ['clip', 'copy'], ['sys', 'chart'], ['set', 'gear']];

/* ---------- calendar and quick actions, on the first tab ---------- */
let month = 0, showCal = false;
/* `dayAct` makes each day a button: it gives the action for a date, and `chosen` is the one picked */
function calendar(dayAct, chosen) {
  const today = new Date(), first = new Date(today.getFullYear(), today.getMonth() + month, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = weekdayLetters().map(d => `<i>${d}</i>`).concat(Array(first.getDay()).fill('<span></span>'));
  for (let d = 1; d <= days; d++) {
    const date = new Date(first.getFullYear(), first.getMonth(), d), look = !month && d === today.getDate() ? ' class="today"' : '';
    cells.push(dayAct ? `<button${look} data-do="${dayAct(date)}" aria-pressed="${date.toDateString() === chosen?.toDateString()}">${d}</button>` : `<span${look}>${d}</span>`);
  }
  return `<div class="row cal"><div class="r"><button class="hint" data-do="month:-1" aria-label="${tr('now.previous_month')}">‹</button><b class="g">${dateText(first, { month: 'long', year: 'numeric' })}</b><button class="hint" data-do="month:1" aria-label="${tr('now.next_month')}">›</button></div><div class="days">${cells.join('')}</div></div>`;
}
let awake = false;
const actions = () => `<div class="quick">${[['run:screenshot', 'shot', tr('now.capture')], ['run:lock', 'lock', tr('now.lock')], ['awake', 'eye', tr('now.keep_awake')], ['cmd:mic_mute', sys?.mic_muted ? 'micx' : 'mic', sys?.mic_muted ? tr('mic.muted_short') : tr('mic.name')], ['run:calculator', 'calc', tr('now.calculator')]]
  .map(([d, i, l]) => `<button data-do="${d}" aria-pressed="${(d === 'awake' && awake) || (d === 'cmd:mic_mute' && !!sys?.mic_muted)}">${I(i)}${l}</button>`).join('')}</div>`;
Object.assign(A, {
  month(n) { month += +n }, cal() { showCal = !showCal; month = 0 },
  run(what) { invoke('action', { what }); close() },
  awake() { awake = !awake; control('awake', awake) }
});

/* ---------- system extras ---------- */
const speed = n => n >= 1048576 ? oneDecimal(n / 1048576) + ' MB/s' : Math.round(n / 1024) + ' KB/s';
values.net = () => `↓ ${speed(sys?.net_down ?? 0)}   ↑ ${speed(sys?.net_up ?? 0)}`;
const sysBase = H.sys;
H.sys = () => sysBase() + '</div>' + drivesCard() + networkCard() + portsCard() + devicesCard();

/* ---------- typing: the island only takes keyboard focus while a field is in use ---------- */
const typing = () => document.activeElement?.matches?.('[data-text]');
document.addEventListener('pointerdown', async e => {
  const field = e.target.closest('[data-text]');
  if (field) { await invoke('focusable', { on: true, back: false }); field.focus() }
});
document.addEventListener('focusout', e => { if (e.target.matches('[data-text]') && !S.keys) invoke('focusable', { on: false, back: false }) });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.target.blur?.(); close() }
  else if (e.key === 'Enter' && e.target.dataset.text === 'city' && e.target.value.trim()) { const v = e.target.value.trim(); e.target.blur(); searchCity(v) }
});
