/* How much Rick asks. The mode without limits is apart from the others: Rust keeps its time (free.rs), and this only shows it. */

/* what is left of it: { isOn, endsAt }, with no `endsAt` when it has no end */
let freeLeft = { isOn: false, endsAt: 0 }, freeTimer = 0;
/* the warning in sight: 'unlock' the first time, 'always' before it goes on without an end */
let freeWarningShown = '';
const isFree = () => freeLeft.isOn && (!freeLeft.endsAt || freeLeft.endsAt > Date.now());

/* the same as in Rust */
const FREE_TIMES = ['15m', '30m', '1h', '1d', 'always'];
const freeTime = () => FREE_TIMES.includes(cfg.rick.freeFor) ? cfg.rick.freeFor : FREE_TIMES[0];

function takeFreeLeft({ is_on, seconds } = {}) {
  freeLeft = { isOn: !!is_on, endsAt: seconds == null ? 0 : Date.now() + seconds * 1000 };
  clearTimeout(freeTimer);
  if (freeLeft.isOn && freeLeft.endsAt) freeTimer = setTimeout(freeRanOut, seconds * 1000 + 1000);
  draw();
}
async function freeRanOut() {
  const left = await invoke('rick_free_left');
  takeFreeLeft(left);
  if (left && !left.is_on) flash('freeover', 12000);
}
async function turnFreeOn() { takeFreeLeft(await invoke('rick_free_on', { lasts: freeTime() })) }
async function turnFreeOff() { await invoke('rick_free_off'); takeFreeLeft() }
/* whoever had the mode before this one is told that it is another now, once, and accepts it again */
function tellOfUnlimited() {
  if (!cfg.rick.mayFree) return;
  saveRick({ mayFree: undefined });
  flash('freechanged', 15000);
}
invoke('rick_free_left').then(left => { takeFreeLeft(left); tellOfUnlimited() });
N.freechanged = () => [I('alert'), tr('rick.free_changed'), tr('rick.free_changed_hint'), `<button class="p fix" data-do="seemodes">${tr('common.view')}</button>`, 460];
/* nobody was told that it asks again, and the next order could wait unseen */
N.freeover = () => [I('lock'), tr('rick.free_over'), tr('rick.free_over_hint'), `<button class="p fix" data-do="freeagain">${tr('rick.free_again')}</button>`, 440];

/* ---------- how it is shown ---------- */
const FREE_WARNINGS = { unlock: ['rick.free_title', 'rick.free_text', 'freeyes'], always: ['rick.free_always_title', 'rick.free_always_text', 'freealways'] };
function freeWarning() {
  const [title, text, yes] = FREE_WARNINGS[freeWarningShown];
  return `<div class="card free-warning"><div class="row"><span class="warned">${I('alert')}</span><span class="g wrap"><b>${tr(title)}</b><small class="wrap">${tr(text)}</small></span></div>
  <div class="row"><span class="g"></span><button class="p fix" data-do="freenot">${tr('check.cancel')}</button><button class="p a fix" data-do="${yes}">${tr('rick.free_yes')}</button></div></div>`;
}
function freeLeftText() {
  if (!freeLeft.endsAt) return tr('rick.free_no_end');
  const minutes = Math.ceil((freeLeft.endsAt - Date.now()) / 60000);
  return minutes > 60 ? tr('rick.free_left_hours', { n: Math.round(minutes / 60) }) : tr('rick.free_left', { n: minutes });
}
const RICK_MODES = ['manual', 'plan', 'auto', 'files'];
const modeRow = (mode, isOn) => `<button class="row" role="radio" aria-checked="${isOn}" data-do="rickmode:${mode}" style="--tint:${asInk(MODE_COLORS[mode].tint)}"><span class="radio"></span>${orb(mode)}<span class="g">${tr('rick.mode_' + mode)}<small class="wrap">${mode === 'free' && isOn ? freeLeftText() : tr(`rick.mode_${mode}_hint`)}</small></span></button>`;
const freeTimeRow = () => `<div class="row models free-time"><span class="g">${tr('rick.free_for')}</span>${choiceOf('freefor', FREE_TIMES.map(time => [time, tr('rick.free_' + time)]), freeTime())}</div>`;
const modeRows = () => `<div class="card" role="radiogroup" aria-label="${tr('rick.part_ask')}">${RICK_MODES.map(mode => modeRow(mode, !isFree() && cfg.rick.mode === mode)).join('')}${cfg.rick.mayUnlimited ? modeRow('free', isFree()) + (isFree() ? freeTimeRow() : '') : ''}</div>`;
/* it is unlocked here, once, and never offered anywhere else */
const freeOffer = () => freeWarningShown ? freeWarning() : cfg.rick.mayUnlimited ? '' : `<div class="card">${rowSaying(tr('rick.mode_free'), tr('rick.mode_free_hint'), fixButton(fix('freewarn', tr('rick.free_unlock'))), I('alert'))}</div>`;
RICK_PARTS.rickask = { opens() { freeWarningShown = '' }, draw: () => partTitle(tr('rick.part_ask'), tr('rick.ask_hint')) + modeRows() + freeOffer() + modeTableFold() };

/* on already, the new time counts from now */
function chooseFreeTime(time) { saveRick({ freeFor: time }); if (isFree()) turnFreeOn() }
Object.assign(A, {
  rickmode(mode) { if (mode === 'free') return void turnFreeOn(); saveRick({ mode }); if (isFree()) turnFreeOff() },
  freefor(time) { if (time === freeTime()) return; if (time === 'always') freeWarningShown = 'always'; else { freeWarningShown = ''; chooseFreeTime(time) } },
  freealways() { freeWarningShown = ''; saveRick({ freeFor: 'always' }); turnFreeOn() },
  seemodes() { if (S.note?.k === 'freechanged') next(); openRickPart('rickask') },
  freewarn() { freeWarningShown = 'unlock' },
  freenot() { freeWarningShown = '' },
  freeyes() { freeWarningShown = ''; saveRick({ mayUnlimited: true }); turnFreeOn() },
  freeagain() { if (S.note?.k === 'freeover') next(); if (cfg.rick.mayUnlimited) turnFreeOn() }
});
