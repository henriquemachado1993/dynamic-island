/* The order of the tabs, changed by dragging: the icons in the bar itself, or the rows of the settings. With the
   keyboard, Alt and the arrows do the same. */

P.grip = '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>';
const DRAG_AFTER = 6, EDGE_OF_LIST = 44, SLOWEST_SCROLL = 2, FASTEST_SCROLL = 9, SETTLES_MS = 160;
/* { item, items, vertical, step, from, to, start, at, scale, pane, scrolled, lifted } */
let tabDrag = null;

/* only the tabs in `shown` change places: the hidden ones keep theirs */
function orderTabs(shown) {
  const names = [...shown];
  cfg.tabs = allTabs().map(([tab]) => shown.includes(tab) ? names.shift() : tab);
  store('cfg', cfg);
}
const moved = (list, from, to) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next };

/* ---------- with the pointer ---------- */
function takeTab(e) {
  const item = e.target.closest('[data-tab-item]');
  if (e.button || !item || e.target.closest('.tog')) return;
  const items = [...item.parentElement.querySelectorAll(':scope > [data-tab-item]')], vertical = item.classList.contains('row');
  if (items.length < 2) return;
  const place = element => element.getBoundingClientRect()[vertical ? 'top' : 'left'], start = vertical ? e.clientY : e.clientX;
  tabDrag = {
    item, items, vertical, start, at: start, from: items.indexOf(item), to: items.indexOf(item), step: place(items[1]) - place(items[0]),
    // The size chosen in the settings scales the whole island.
    scale: item.getBoundingClientRect().width / item.offsetWidth, pane: vertical ? item.closest('.pane') : null, scrolled: item.closest('.pane')?.scrollTop ?? 0, lifted: false
  };
}
function liftTab(e) {
  tabDrag.lifted = true;
  // The click that ends it does not open the tab.
  swallow = true;
  tabDrag.item.setPointerCapture(e.pointerId);
  tabDrag.item.classList.add('lifted'); tabDrag.item.parentElement.classList.add('sorting');
  if (tabDrag.pane) requestAnimationFrame(scrollWhileDragging);
}
const shift = (element, vertical, distance) => { element.style.translate = distance ? (vertical ? `0 ${distance}px` : `${distance}px 0`) : '' };
function placeTabs() {
  const { item, items, vertical, step, from, start, at, scale, pane, scrolled } = tabDrag, last = items.length - 1;
  const way = at - start + (pane ? (pane.scrollTop - scrolled) * scale : 0), kept = Math.max(-from * step, Math.min((last - from) * step, way));
  const to = tabDrag.to = from + Math.round(kept / step);
  items.forEach((other, i) => { if (other !== item) shift(other, vertical, (i > from && i <= to ? -step : i < from && i >= to ? step : 0) / scale) });
  shift(item, vertical, kept / scale);
}
/* near the top or the bottom the list comes along, faster the closer it gets */
function scrollWhileDragging() {
  if (!tabDrag?.lifted) return;
  const { top, bottom } = tabDrag.pane.getBoundingClientRect(), above = top + EDGE_OF_LIST * 2 - tabDrag.at, below = tabDrag.at - bottom + EDGE_OF_LIST;
  const speed = above > 0 ? -above : below > 0 ? below : 0;
  if (speed) { tabDrag.pane.scrollTop += Math.sign(speed) * Math.max(SLOWEST_SCROLL, Math.min(FASTEST_SCROLL, Math.abs(speed) / 4)); placeTabs() }
  requestAnimationFrame(scrollWhileDragging);
}
function dropTab(isKept) {
  if (!tabDrag) return;
  const { item, items, vertical, step, from, to, scale, lifted } = tabDrag;
  tabDrag = null;
  if (!lifted) return;
  // It glides into its place, and only then the page is drawn in the new order.
  item.classList.add('settling');
  shift(item, vertical, isKept ? (to - from) * step / scale : 0);
  if (!isKept) items.forEach(other => shift(other, vertical, 0));
  setTimeout(() => {
    item.classList.remove('lifted', 'settling'); item.parentElement?.classList.remove('sorting');
    items.forEach(other => shift(other, vertical, 0));
    if (isKept && to !== from) orderTabs(moved(items.map(({ dataset }) => dataset.tabItem), from, to));
    draw();
  }, SETTLES_MS);
}
isl.addEventListener('pointerdown', takeTab);
document.addEventListener('pointermove', e => {
  if (!tabDrag) return;
  if (!(e.buttons & 1)) return dropTab(false);
  tabDrag.at = tabDrag.vertical ? e.clientY : e.clientX;
  if (!tabDrag.lifted && Math.abs(tabDrag.at - tabDrag.start) < DRAG_AFTER) return;
  if (!tabDrag.lifted) liftTab(e);
  placeTabs();
});
document.addEventListener('pointerup', () => dropTab(true));
document.addEventListener('pointercancel', () => dropTab(false));

/* ---------- with the keyboard ---------- */
function stepTab(tab, by, shown) {
  const from = shown.indexOf(tab), to = from + by;
  if (from < 0 || to < 0 || to >= shown.length) return false;
  orderTabs(moved(shown, from, to));
  return true;
}
document.addEventListener('keydown', e => {
  const item = e.altKey && e.key.startsWith('Arrow') && document.activeElement?.closest('[data-tab-item]');
  if (!item) return;
  const inSettings = item.classList.contains('row'), by = { [inSettings ? 'ArrowUp' : 'ArrowLeft']: -1, [inSettings ? 'ArrowDown' : 'ArrowRight']: 1 }[e.key];
  if (!by) return;
  e.preventDefault();
  if (stepTab(item.dataset.tabItem, by, (inSettings ? allTabs() : orderedTabs()).map(([tab]) => tab))) draw();
});
