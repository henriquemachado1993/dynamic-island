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

const RICK_MODES = ['auto', 'files', 'manual', 'plan'];
const modeRow = (mode, isOn) => `<button class="row mode-row" role="radio" aria-checked="${isOn}" data-do="rickmode:${mode}"><span class="g">${tr('rick.mode_' + mode)}<small class="wrap">${mode === 'free' && isOn ? tr('rick.free_left', { n: Math.ceil((freeEndsAt - Date.now()) / 60000) }) : tr(`rick.mode_${mode}_hint`)}</small></span>${isOn ? I('ok') : ''}</button>`;
const modeRows = () => `<div class="group-title">${tr('rick.modes')}</div><div class="card" role="radiogroup">${RICK_MODES.map(mode => modeRow(mode, !isFree() && cfg.rick.mode === mode)).join('')}${cfg.rick.mayFree ? modeRow('free', isFree()) : ''}</div>`
  + (isWarningFree ? freeWarning() : cfg.rick.mayFree ? '' : `<button class="row" data-do="freewarn"><span class="g">${tr('rick.free_unlock')}</span>${I('more')}</button>`);
Object.assign(A, {
  rickmode(mode) { if (mode === 'free') return void setFree(true); saveRick({ mode }); if (isFree()) setFree(false) },
  freewarn() { isWarningFree = true },
  freenot() { isWarningFree = false },
  freeyes() { isWarningFree = false; saveRick({ mayFree: true }); setFree(true) }
});
