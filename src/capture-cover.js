/* The dark layer over one screen, where the area to capture is chosen: a part, a window or the whole screen. */

const cfg = (() => { try { return JSON.parse(localStorage.cfg) } catch { return {} } })();
const { core, event } = window.__TAURI__, own = window.__TAURI__.webviewWindow.getCurrentWebviewWindow();
const ask = (command, given) => core.invoke(command, given).catch(reason => console.error(command, reason));
const listen = (name, hear) => event.listen(name, ({ payload }) => hear(payload));
const partBox = document.querySelector('#part'), sizeText = document.querySelector('#size'), tip = document.querySelector('#tip'), count = document.querySelector('#count');
const WINDOW_LOOKED_EVERY_MS = 60, SIZE_ROOM = 90;

/* `part` is in the measures of the page; `drag` says what the pointer is doing to it */
let reach = 'part', part = null, drag = null, lookedAt = 0, under = null, isCounting = false;
const room = () => ({ w: innerWidth, h: innerHeight });

function drawPart(label) {
  document.body.className = `reach-${reach}${part ? ' aimed' : ''}${isCounting ? ' counting' : ''}`;
  partBox.hidden = !part;
  tip.textContent = part ? '' : tr('capture.tip_' + reach);
  if (!part) return;
  Object.assign(partBox.style, { left: part.x + 'px', top: part.y + 'px', width: part.w + 'px', height: part.h + 'px' });
  const real = realArea(part, devicePixelRatio);
  sizeText.textContent = label || `${real.w} × ${real.h}`;
  const isSmall = part.h < SIZE_ROOM || part.w < SIZE_ROOM * 2;
  sizeText.className = !isSmall ? '' : part.y + part.h + 50 < innerHeight ? 'outside' : 'above';
}
const tellPart = () => ask('choose_part', { area: part ? realArea(part, devicePixelRatio) : null });

/* ---------- a part ---------- */
function startDrag(e) {
  const corner = e.target.dataset.corner, at = { x: e.clientX, y: e.clientY };
  if (corner) return { fixed: oppositeCorner(part, corner) };
  return part && partBox.contains(e.target) ? { moves: part, at } : { fixed: at, before: part };
}
function dragTo(e) {
  part = drag.moves ? movedArea(drag.moves, e.clientX - drag.at.x, e.clientY - drag.at.y, room()) : pulledArea(drag.fixed, { x: e.clientX, y: e.clientY }, room());
  drawPart();
}
function endDrag() {
  // A click without moving is not an area.
  if (!isWorthCapturing(part ?? { w: 0, h: 0 })) part = drag.before ?? null;
  drag = null;
  drawPart(); tellPart();
}

/* ---------- a window ---------- */
async function lookUnder() {
  if (Date.now() - lookedAt < WINDOW_LOOKED_EVERY_MS) return;
  lookedAt = Date.now();
  const found = await ask('window_under');
  if (reach !== 'window' || isCounting) return;
  under = found;
  const scale = devicePixelRatio;
  part = found && { x: found.x / scale, y: found.y / scale, w: found.w / scale, h: found.h / scale };
  drawPart(found?.title);
}
/* another click changes the choice */
async function pickWindow() {
  lookedAt = 0; await lookUnder();
  if (under) { document.body.dataset.picked = '1'; ask('choose_window', { id: under.id }) }
}
const isPicked = () => reach === 'window' && document.body.dataset.picked === '1';

document.addEventListener('pointerdown', e => {
  if (e.button || isCounting) return;
  if (reach === 'screen') return ask('choose_screen');
  if (reach === 'window') return pickWindow();
  drag = startDrag(e);
  document.body.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', e => { if (drag) dragTo(e); else if (reach === 'window' && !isPicked()) lookUnder() });
document.addEventListener('pointerup', () => { if (drag) endDrag() });
document.addEventListener('pointercancel', () => { if (drag) endDrag() });
document.addEventListener('contextmenu', e => e.preventDefault());

function useReach(next) {
  reach = next; part = under = drag = null; document.body.dataset.picked = '';
  drawPart();
  // The first screen is ready to go; with others, a click on one changes it.
  if (reach === 'screen' && own.label === 'capture-0') ask('choose_screen');
}
listen('capture_reach', useReach);
/* chosen here or on another screen, where this one lets go of what it had */
listen('capture_chosen', ({ label, area, title }) => {
  if (label !== own.label) { part = under = null; document.body.dataset.picked = ''; return drawPart() }
  if (reach === 'screen' && area) { part = { x: 0, y: 0, ...room() }; drawPart() }
  if (reach === 'window') drawPart(title);
});
listen('capture_nudge', () => { tip.classList.remove('nudge'); void tip.offsetWidth; tip.classList.add('nudge') });
listen('capture_count', left => {
  isCounting = !!left;
  drawPart(under?.title);
  count.textContent = part && left ? left : '';
  if (part) Object.assign(count.style, { left: part.x + part.w / 2 + 'px', top: part.y + part.h / 2 + 'px' });
});
listen('capture_frame', () => { document.body.className = 'frame' });
drawPart();
ask('cover_ready').then(useReach);
