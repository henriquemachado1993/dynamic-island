/* How much Rick asks. Without questions is apart from the others: Rust keeps its time, and it ends by itself. */

let freeEndsAt = 0, freeTimer = 0, isWarningFree = false;
const isFree = () => freeEndsAt > Date.now();
async function setFree(set) {
  const seconds = await invoke('rick_free', { set }) ?? 0;
  freeEndsAt = Date.now() + seconds * 1000;
  clearTimeout(freeTimer);
  if (seconds) freeTimer = setTimeout(() => draw(), seconds * 1000 + 100);
  draw();
}
setFree(null);
const freeWarning = () => `<div class="card free-warning"><div class="row"><span class="warned">${I('alert')}</span><span class="g wrap"><b>${tr('rick.free_title')}</b><small class="wrap">${tr('rick.free_text')}</small></span></div>
  <div class="row"><span class="g"></span><button class="p fix" data-do="freenot">${tr('check.cancel')}</button><button class="p a fix" data-do="freeyes">${tr('rick.free_yes')}</button></div></div>`;

const RICK_MODES = ['manual', 'plan', 'auto', 'files'];
const modeRow = (mode, isOn) => `<button class="row" role="radio" aria-checked="${isOn}" data-do="rickmode:${mode}"><span class="radio"></span><span class="g">${tr('rick.mode_' + mode)}<small class="wrap">${mode === 'free' && isOn ? tr('rick.free_left', { n: Math.ceil((freeEndsAt - Date.now()) / 60000) }) : tr(`rick.mode_${mode}_hint`)}</small></span></button>`;
const modeRows = () => `<div class="card" role="radiogroup" aria-label="${tr('rick.part_ask')}">${RICK_MODES.map(mode => modeRow(mode, !isFree() && cfg.rick.mode === mode)).join('')}${cfg.rick.mayFree ? modeRow('free', isFree()) : ''}</div>`;
/* it is unlocked here, once, and never offered anywhere else */
const freeOffer = () => isWarningFree ? freeWarning() : cfg.rick.mayFree ? '' : `<div class="card">${rowSaying(tr('rick.mode_free'), tr('rick.mode_free_hint'), fixButton(fix('freewarn', tr('rick.free_unlock'))), I('alert'))}</div>`;
RICK_PARTS.rickask = { opens() { isWarningFree = false }, draw: () => partTitle(tr('rick.part_ask'), tr('rick.ask_hint')) + modeRows() + freeOffer() };
Object.assign(A, {
  rickmode(mode) { if (mode === 'free') return void setFree(true); saveRick({ mode }); if (isFree()) setFree(false) },
  freewarn() { isWarningFree = true },
  freenot() { isWarningFree = false },
  freeyes() { isWarningFree = false; saveRick({ mayFree: true }); setFree(true) }
});
