/* A redraw replaces what is on screen. Here what is still there goes on from where it was: words give way to others,
   steps rise in their list and a bar grows, instead of all jumping at once. */

const CALM = 'cubic-bezier(.45,0,.1,1)', ARRIVES = 'cubic-bezier(.25,.8,.25,1)', OPENS = 'cubic-bezier(.16,1,.3,1)';
const lessMotion = matchMedia('(prefers-reduced-motion:reduce)');
const byName = (root, name) => new Map([...root.querySelectorAll(`[data-${name}]`)].map(piece => [piece.dataset[name], piece]));

/* the closed island while its words change */
const closedLine = root => root.querySelector('.c:has(>.words)');

function holdMoves(root) {
  if (lessMotion.matches) return null;
  return {
    words: root.querySelector('.words>.step'), room: closedLine(root)?.offsetWidth ?? 0,
    steps: new Map([...byName(root, 'step')].map(([name, piece]) => [name, piece.offsetTop])),
    bars: new Map([...byName(root, 'bar')].map(([name, piece]) => [name, piece.offsetWidth]))
  };
}
function moveWords(root, old) {
  const words = root.querySelector('.words>.step');
  if (!old || !words || old.textContent === words.textContent) return;
  old.classList.add('ghost'); words.after(old);
  old.animate([{ opacity: 1 }, { opacity: 0, translate: '0 -5px' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
  // The island opens first: the words need the room.
  words.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 300, delay: 120, easing: ARRIVES, fill: 'backwards' });
}
function moveSteps(root, places) {
  if (!places.size) return;
  for (const [name, piece] of byName(root, 'step')) {
    const from = places.get(name) - piece.offsetTop;
    if (from) piece.animate([{ translate: `0 ${from}px` }, { translate: '0 0' }], { duration: 420, easing: CALM });
    else if (!places.has(name)) piece.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 340, delay: 80, easing: ARRIVES, fill: 'backwards' });
  }
}
function moveBars(root, widths) {
  for (const [name, piece] of byName(root, 'bar')) {
    const from = widths.get(name), to = piece.offsetWidth;
    if (from !== undefined && from !== to) piece.animate([{ width: from + 'px' }, { width: to + 'px' }], { duration: 500, easing: CALM });
  }
}
/* Short words do not close the island at once: longer ones often come right after. */
const ROOM_KEPT_MS = 1500;
let roomTimer = 0;
function keepRoom(root, before) {
  clearTimeout(roomTimer);
  const line = closedLine(root);
  if (!before?.room || !line || line.offsetWidth >= before.room) return;
  line.style.minWidth = before.room + 'px';
  roomTimer = setTimeout(leaveRoom, ROOM_KEPT_MS, line);
}
function leaveRoom(line) {
  if (!view.contains(line)) return;
  const from = line.offsetWidth;
  line.style.minWidth = '';
  fit(); moveRoom(line, from);
}
/* the line keeps to the edges of the island (.calm in style.css) all the way, so nothing in it is cut */
function moveRoom(line, from) {
  const to = line?.offsetWidth;
  if (line && from && from !== to) line.animate([{ width: from + 'px' }, { width: to + 'px' }], { duration: 320, easing: OPENS });
}
function moveOn(root, before) {
  if (!before) return;
  moveRoom(closedLine(root), before.room);
  moveWords(root, before.words); moveSteps(root, before.steps); moveBars(root, before.bars);
}
