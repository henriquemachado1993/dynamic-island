/* Gestures. Closed: swipe sideways to change activity or dismiss, pull away from the edge to open, push to it to
   put the island out of the way, hold for the hub.
   Open: push back to the edge to close, two fingers sideways to change tab. */

let g = null, swallow = false;
const inward = dy => cfg.pos === 'bottom' ? -dy : dy;

/* returns whether there was anything to change */
function swipe(dir) {
  if (S.note) { dismiss(); return true }
  // What would change is out of sight.
  if (isTucked()) return false;
  const list = act();
  if (list.length > 1) { S.first = ORDER.filter(k => list.includes(k)).at((ORDER.filter(k => list.includes(k)).indexOf(list[0]) + dir) % list.length); return true }
  // Alone, it leaves the front until it starts again. Camera, microphone and what waits for an answer always stay in sight.
  if (list[0] && ![...AMBIENT, ...INSISTENT].includes(list[0])) { gone.add(list[0]); return true }
  return false;
}
function shiftTab(dir) {
  const tabs = orderedTabs().map(t => t[0]), to = tabs[tabs.indexOf(S.tab) + dir];
  if (to) A.tab(to);
}
function release() {
  if (!g) return;
  clearTimeout(g.hold);
  isl.classList.remove('drag'); isl.style.translate = '';
  g = null;
}
isl.addEventListener('pointerdown', e => {
  if (e.button || S.drop || S.choosing || g) return;
  if (e.target.closest('input, textarea, [data-drag], [data-tab-item], .strip') || ((S.exp || S.note) && e.target.closest('button'))) return;
  g = { x: e.clientX, y: e.clientY, axis: null, open: !!S.exp };
  if (!S.exp && !S.note) g.hold = setTimeout(() => { release(); swallow = true; comeBack(); A.hub(); draw() }, 450);
});
document.addEventListener('pointermove', e => {
  if (!g) return;
  if (!(e.buttons & 1)) return release();
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (!g.axis) {
    if (Math.hypot(dx, dy) < 8) return;
    clearTimeout(g.hold);
    g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    swallow = true;
    isl.setPointerCapture(e.pointerId);
    isl.classList.add('drag');
  }
  // It gives a little and resists more the further it is pulled.
  const give = d => Math.sign(d) * 40 * (1 - Math.exp(-Math.abs(d) / 90));
  isl.style.translate = g.axis === 'x' ? (g.open ? '' : `${give(dx)}px 0`) : isNotch() ? '' : `0 ${give(dy)}px`;
});
document.addEventListener('pointerup', e => {
  setTimeout(() => swallow = false, 50);
  if (!g) return;
  const { axis, open, x, y } = g, dx = e.clientX - x, dy = inward(e.clientY - y);
  release();
  if (axis === 'x' && !open && Math.abs(dx) > 36) swipe(dx < 0 ? 1 : -1);
  else if (axis === 'y' && open && dy < -30) S.exp = null;
  else if (axis === 'y' && !open && pushedToEdge(dy, e.clientY)) S.note ? dismiss() : tuck();
  else if (axis === 'y' && !open && dy > 24 && !S.note) { comeBack(); A.open() }
  else return;
  draw();
});
document.addEventListener('pointercancel', () => { release(); swallow = false });
// The click that ends a gesture is not a click.
document.addEventListener('click', e => { if (swallow) { swallow = false; e.stopImmediatePropagation(); e.preventDefault() } }, true);

let slid = 0, slidAt = 0, rested = true;
isl.addEventListener('wheel', e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  // One movement of the fingers, however long it glides, is one step.
  if (Date.now() - slidAt > 180) { slid = 0; rested = true }
  slidAt = Date.now();
  slid += e.deltaX;
  if (!rested || Math.abs(slid) < 50) return;
  rested = false;
  const dir = slid > 0 ? 1 : -1;
  if (S.exp === 'hub') shiftTab(dir); else if (!S.exp) swipe(dir);
  draw();
}, { passive: true });
