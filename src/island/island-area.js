/* Tells the native side where the island is, so everything else stays click-through, and what is on
   screen, so nothing is measured for nobody. It looks often only while something moves. */

const MOVING_MS = 150, STILL_MS = 1000, SETTLES_IN_MS = 1500;
let areaTimer = 0, movedAt = 0, sentArea = '', seenKinds = '', seenTab = '';
/* what a tab does when it comes on screen, and when it leaves */
const TAB_SHOWN = {};
function tellTab() {
  const tab = S.exp === 'hub' ? S.tab : '';
  if (tab === seenTab) return;
  TAB_SHOWN[seenTab]?.(false); TAB_SHOWN[tab]?.(true);
  seenTab = tab;
}
/* how many are looking at each with nothing on screen, for Rick (system-ask.js) */
const lookedFor = { stats: 0, mixer: 0 };
function tellWhatIsShown() {
  tellTab();
  const bars = isSeen() && !!isl.querySelector('.view:not(.out) .eq:not(.off)'), stats = lookedFor.stats > 0 || (S.exp === 'hub' && S.tab === 'sys'), mixer = lookedFor.mixer > 0 || S.exp === 'mixer';
  const kinds = `${bars} ${stats} ${mixer}`;
  if (kinds === seenKinds) return;
  seenKinds = kinds;
  invoke('watching', { bars, stats, mixer }).then(() => stats && control('hello'));
}
/* every shape that takes clicks: a part with one of its own adds it here */
const SHAPES = [isl, bub];
function tellArea() {
  const rects = SHAPES.filter(e => !e.classList.contains('off')).map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } });
  const area = JSON.stringify(rects);
  if (area === sentArea) return;
  sentArea = area; movedAt = Date.now();
  invoke('hit', { rects });
}
function lookAtArea() {
  tellWhatIsShown(); tellArea();
  areaTimer = setTimeout(lookAtArea, Date.now() - movedAt < SETTLES_IN_MS ? MOVING_MS : STILL_MS);
}
/* called when the island is about to change its size or what it shows */
function areaChanges() {
  movedAt = Date.now();
  clearTimeout(areaTimer);
  areaTimer = setTimeout(lookAtArea, 0);
}
