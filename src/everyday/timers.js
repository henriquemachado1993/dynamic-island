/* Timers, pomodoro cycles and the stopwatch. Several timers run at once; the next to end is in front. */

const old = load('timer', null);
let timers = load('timers', old ? [{ id: 1, name: '', base: old.all, all: old.all, end: old.end, left: old.left }] : []);
delete localStorage.timer;
const saveTimers = () => store('timers', timers);
const leftOf = t => t.end ? (t.end - Date.now()) / 1000 : t.left;
const front = () => [...timers].sort((a, b) => !a.end - !b.end || leftOf(a) - leftOf(b))[0];
const timerBy = id => timers.find(t => t.id === +id);
const shown = () => timerBy(S.tid) ?? front();

const ROUNDS = 4;
const span = s => s % 60 ? fmt(s) : s % 3600 ? `${s / 60} min` : `${s / 3600} h`;
const nameOf = t => !t.pomo ? t.name || tr('timer.named', { length: span(t.base) }) : t.pomo.phase === 'work' ? tr('timer.focus', { round: t.pomo.round, rounds: ROUNDS }) : t.pomo.phase === 'rest' ? tr('timer.rest') : tr('timer.long_rest');

let lastId = 0;
function addTimer(seconds, name = '', pomo = null, id = 0) {
  lastId = Math.max(Date.now(), lastId + 1);
  const t = { id: id || lastId, name, base: seconds, all: seconds, end: Date.now() + seconds * 1000, left: seconds, pomo };
  timers.push(t); saveTimers();
  return t;
}
const pomodoro = (work, rest) => addTimer(work * 60, '', { work, rest, long: rest * 3, round: 1, phase: 'work' });
/* work, rest, work, rest ... and a long rest after the last round, which ends the cycle */
function following(p) {
  if (p.phase === 'long') return null;
  if (p.phase === 'rest') return { ...p, phase: 'work', round: p.round + 1 };
  return { ...p, phase: p.round < ROUNDS ? 'rest' : 'long' };
}

/* "10", "1:30", "45s", "1h20" or "1,5 min", with a name before or after it */
function parseTimer(text) {
  const number = s => parseFloat(s.replace(',', '.'));
  const forms = [
    [/(?:^|\s)(\d+):(\d{2})(?::(\d{2}))?(?=\s|$)/, m => m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2]],
    [/(?:^|\s)(\d+(?:[.,]\d+)?)\s*h(?:oras?|ours?|rs?)?\s*(?:(\d+)\s*(?:m(?:in(?:utos?|utes?|s)?)?)?)?(?=\s|$)/i, m => number(m[1]) * 3600 + +(m[2] ?? 0) * 60],
    [/(?:^|\s)(\d+(?:[.,]\d+)?)\s*s(?:eg(?:undos?)?|ec(?:onds?|s)?)?(?=\s|$)/i, m => number(m[1])],
    [/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:m(?:in(?:utos?|utes?|s)?)?)?(?=\s|$)/i, m => number(m[1]) * 60]
  ];
  for (const [form, seconds] of forms) {
    const m = text.match(form);
    if (!m) continue;
    const s = Math.round(seconds(m));
    return s >= 1 && s <= 86400 ? { seconds: s, name: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim().slice(0, 40) } : null;
  }
  return null;
}

function expire() {
  for (const t of timers.filter(t => t.end && leftOf(t) <= 0)) {
    // One that ran out while the computer was off is announced, but quietly, and starts nothing.
    const late = leftOf(t) < -120, next = t.pomo && !late ? following(t.pomo) : null;
    if (cfg.sound && !late && allowed('tdone')) invoke('alarm', { on: true });
    timers = timers.filter(x => x !== t);
    const started = next && addTimer(next[next.phase] * 60, '', next, t.id);
    saveTimers();
    if (!started && S.exp === 'timer' && !timers.length) S.exp = null;
    flash('tdone', 12000, t.pomo
      ? { title: tr('timer.finished', { name: nameOf(t) }), sub: started ? tr('timer.started', { name: nameOf(started), length: span(started.base) }) : t.pomo.phase === 'long' ? tr('timer.cycle_done') : '', again: started ? null : t }
      : { title: tr('timer.time_up'), sub: nameOf(t), again: t });
  }
}
/* closed and with nothing counting, only the clock can change */
const TICK_MS = 500, QUIET_TICKS = 4;
let ticks = 0;
const isCounting = () => timers.length > 0 || !!watch?.start || !!S.exp || !!S.note;
setInterval(() => { if (isCounting() || ++ticks % QUIET_TICKS === 0) { expire(); draw() } }, TICK_MS);

let watch = load('watch', null);
const watchTime = () => !watch ? 0 : (watch.acc + (watch.start ? Date.now() - watch.start : 0)) / 1000;
const saveWatch = () => store('watch', watch);

values.tl = id => { const t = timerBy(id); return t ? fmt(Math.ceil(leftOf(t))) : '' };
values.sw = () => fmt(watchTime());
rings.timer = id => { const t = timerBy(id); return t ? leftOf(t) / t.all : 0 };
N.tdone = d => [I('timer'), esc(d.title), esc(d.sub), d.again ? `<button class="p" style="flex:none" data-do="again">${tr('timer.repeat')}</button>` : '', 380];
V['c-timer'] = () => { const t = front(); return C(`${ring(t.id)}<span class="sp"></span><span style="color:var(--accink)">${T('tl:' + t.id)}</span>`) };
summary.timer = () => { const t = front(); return [ring(t.id), esc(timers.length > 1 ? tr('timer.and_more', { name: nameOf(t), n: timers.length - 1 }) : nameOf(t)), T('tl:' + t.id)] };
const timerRow = t => `<div class="row">${ring(t.id)}<button class="g txt" data-do="tshow:${t.id}">${esc(nameOf(t))}</button><b>${T('tl:' + t.id)}</b>${bt('tpause:' + t.id, t.end ? 'pause' : 'play', t.end ? tr('common.pause') : tr('common.resume'), 'n sm', 1)}${bt('tstop:' + t.id, 'x', tr('timer.end'), 'n sm')}</div>`;
V['x-timer'] = () => {
  const t = shown();
  if (!t) return V['x-hub']();
  const others = timers.filter(x => x !== t);
  return `<div class="x" style="--w:${t.pomo ? 430 : 380}px"><div class="r">${ring(t.id, 1)}<div class="g"><small>${esc(nameOf(t))}</small><span class="big">${T('tl:' + t.id)}</span></div>${hub()}</div>
    <div class="r" style="margin-top:16px;gap:8px"><button class="p a" data-do="tpause:${t.id}">${t.end ? tr('common.pause') : tr('common.resume')}</button><button class="p" data-do="tmore:${t.id}">+5 min</button>${t.pomo ? `<button class="p" data-do="tskip:${t.id}">${tr('timer.skip')}</button>` : ''}<button class="p" data-do="tstop:${t.id}">${tr('timer.end')}</button></div>
    ${others.length ? `<div class="pane list">${others.map(timerRow).join('')}</div>` : ''}</div>`;
};
V['c-watch'] = () => C(`${I('stopwatch')}<span class="sp"></span><span style="color:var(--accink)">${T('sw')}</span>`);
V['x-watch'] = () => watch ? `<div class="x" style="--w:360px"><div class="r"><div class="g"><small>${tr('timer.stopwatch')}</small><span class="big">${T('sw')}</span></div>${hub()}</div><div class="r" style="margin-top:16px;gap:8px"><button class="p a" data-do="swtoggle">${watch.start ? tr('common.pause') : tr('common.resume')}</button><button class="p" data-do="swstop">${tr('timer.reset')}</button></div></div>` : V['x-hub']();
summary.watch = () => [I('stopwatch'), tr('timer.stopwatch'), T('sw')];

P.stopwatch = '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 13.500l3-3M9.500 2.500h5M18.500 6l1.500 1.500"/>';
let badTimer = '';
H.focus = () => `<input class="field" data-text="timer" placeholder="${tr('timer.placeholder')}" value="${esc(badTimer)}" autocomplete="off" aria-label="${tr('timer.new')}">
  ${badTimer ? `<div class="hint">${tr('timer.not_understood')}</div>` : ''}
  <div class="row">${I('timer')}<span class="g">${tr('timer.minutes')}</span><div class="seg">${[1, 5, 15, 25, 50].map(m => `<button data-do="timer:${m}">${m}</button>`).join('')}</div></div>
  ${timers.map(timerRow).join('')}
  <div class="row">${I('redo')}<span class="g">${tr('timer.pomodoro', { rounds: ROUNDS })}</span><div class="seg"><button data-do="pomo:25,5">25 + 5</button><button data-do="pomo:50,10">50 + 10</button></div></div>
  <div class="row">${I('stopwatch')}<span class="g">${tr('timer.stopwatch')}</span>${watch ? `<b>${T('sw')}</b><button class="p" style="flex:none" data-do="swtoggle">${watch.start ? tr('common.pause') : tr('common.resume')}</button><button class="p" style="flex:none" data-do="swstop">${tr('timer.reset')}</button>` : `<button class="p" style="flex:none" data-do="swtoggle">${tr('timer.start')}</button>`}</div>
  <div class="row">${I('vol')}<span class="g">${tr('timer.sound')}</span><button class="tog" role="switch" aria-checked="${!!cfg.sound}" data-do="sound" aria-label="${tr('timer.sound')}"></button></div>`;

document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset.text !== 'timer' || !e.target.value.trim()) return;
  const text = e.target.value, t = parseTimer(text);
  badTimer = t ? '' : text;
  if (t) { addTimer(t.seconds, t.name); e.target.value = '' }
  e.target.blur();
  draw();
});

const MORE_TIME = 300;
function addTime(id, seconds) { const t = timerBy(id); t.all += seconds; t.left += seconds; if (t.end) t.end += seconds * 1000; saveTimers() }
Object.assign(A, {
  timer(m) { addTimer(m * 60); S.exp = null }, pomo(a) { pomodoro(...a.split(',').map(Number)); S.exp = null },
  tshow(id) { S.tid = +id; S.exp = 'timer' },
  tpause(id) { const t = timerBy(id); if (t.end) { t.left = leftOf(t); t.end = 0 } else t.end = Date.now() + t.left * 1000; saveTimers() },
  tmore(id) { addTime(id, MORE_TIME) },
  tskip(id) {
    const t = timerBy(id), next = following(t.pomo);
    timers = timers.filter(x => x !== t);
    if (next) addTimer(next[next.phase] * 60, '', next, t.id);
    saveTimers();
    if (!timers.length) S.exp = null;
  },
  tstop(id) { timers = timers.filter(t => t.id !== +id); saveTimers(); if (S.exp === 'timer' && !timers.length) S.exp = null },
  again() {
    const t = S.note.data.again;
    next();
    if (t.pomo) pomodoro(t.pomo.work, t.pomo.rest); else addTimer(t.base, t.name);
  },
  swtoggle() { if (!watch) watch = { acc: 0, start: Date.now() }; else if (watch.start) { watch.acc += Date.now() - watch.start; watch.start = 0 } else watch.start = Date.now(); saveWatch() },
  swstop() { watch = null; saveWatch(); if (S.exp === 'watch') S.exp = null },
  sound() { cfg.sound = !cfg.sound; store('cfg', cfg) }
});
