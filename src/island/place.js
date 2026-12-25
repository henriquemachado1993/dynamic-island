/* Where the island is: six places around the screen, picked in the settings or by dragging it with the right button. */

const SIDES = ['left', 'center', 'right'], EDGES = ['top', 'bottom'];
const place = () => invoke('place', { bottom: cfg.pos === 'bottom', side: cfg.side, follow: cfg.mon === 'mouse' });
const spotName = (edge, side) => `${tr('settings.' + edge)}, ${tr('settings.' + side)}`;
const spotButton = (edge, side) => `<button data-do="spot:${edge},${side}" aria-pressed="${cfg.pos === edge && cfg.side === side}" aria-label="${spotName(edge, side)}" data-tip="${spotName(edge, side)}"></button>`;
const placeRow = () => `<div class="row place-row"><span class="g wrap">${tr('settings.position')}<small class="wrap">${tr('settings.drag_hint')}</small></span><div class="spots">${EDGES.flatMap(edge => SIDES.map(side => spotButton(edge, side))).join('')}</div></div>`;
A.spot = choice => { [cfg.pos, cfg.side] = choice.split(','); apply(); place() };

/* ---------- dragging ---------- */
const DRAG_STARTS_AT = 6;
let grabbed = null;
isl.addEventListener('pointerdown', e => { grabbed = e.button === 2 && !S.exp ? { x: e.clientX, y: e.clientY } : null });
document.addEventListener('pointermove', e => {
  if (!grabbed || !(e.buttons & 2)) return;
  if (Math.hypot(e.clientX - grabbed.x, e.clientY - grabbed.y) < DRAG_STARTS_AT) return;
  grabbed = null;
  isl.classList.add('carried');
  // From here on the native side moves the window along with the pointer.
  invoke('carry');
});
/* on the screen, given where the window is */
function islandAt(window) { const { left, top } = isl.getBoundingClientRect(); return { x: window.x / devicePixelRatio + left, y: window.y / devicePixelRatio + top } }
listen('dropped', async ({ bottom, side, x, y }) => {
  const from = islandAt({ x, y });
  cfg.pos = bottom ? 'bottom' : 'top'; cfg.side = side;
  isl.classList.remove('carried');
  apply(); draw();
  const window = await place();
  if (!window) return;
  // It glides from where it was let go instead of jumping.
  const to = islandAt(window);
  dock.animate([{ translate: `${from.x - to.x}px ${from.y - to.y}px` }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.25,1,.5,1)' });
  areaChanges();
});
