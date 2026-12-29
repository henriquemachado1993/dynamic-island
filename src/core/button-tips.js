/* The name of what is under the pointer, for what has no name on screen: `data-tip` in the HTML, with its keys at the end,
   as in "Undo (Ctrl+Z)". `data-tip-about` explains it below, and `data-tip-left` says how long it still lasts. A text cut
   by "..." shows itself whole, without asking. There is one tip for the page, over everything, so the edge of the island
   never cuts it. */

const TIP_WAITS_MS = 500, TIP_STAYS_WARM_MS = 400, TIP_CHECKED_EVERY_MS = 300, TIP_GAP = 4, TIP_INSET = 8;
const KEYS_AT_THE_END = /^(.*) \(((?:Ctrl|Alt|Shift|Win)\+.+)\)$/;
const tip = document.createElement('div');
tip.id = 'button-tip'; tip.setAttribute('aria-hidden', 'true');
document.body.append(tip);
/* `tipOf` is the element with the tip on screen; `tipLeft`, the text just clicked: it does not come back by itself */
let tipOf = null, tipAsked = null, tipTimer = 0, tipWatch = 0, tipHidAt = 0, tipLeft = '';

const splitKeys = text => { const found = text.match(KEYS_AT_THE_END); return found ? [found[1], found[2].replaceAll('+', ' + ')] : [text, ''] };
/* on the closed island the words change all the time */
const isCutText = element => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).textOverflow === 'ellipsis' && !element.closest('.small, input, textarea');
function tipTarget(element) {
  const named = element?.closest?.('[data-tip]');
  return named ?? (element?.closest && isCutText(element) ? element : null);
}
const tipText = element => element.dataset.tip ?? element.textContent.trim();

/* centred under the button, or over it when there is no room, and never out of the sides of the island */
function tipPlace(button, room, size, height) {
  const x = Math.max(room.left + TIP_INSET, Math.min(room.right - TIP_INSET - size.width, button.left + button.width / 2 - size.width / 2));
  const opensUp = document.querySelector('#dock.bottom') || button.bottom + TIP_GAP + size.height > height;
  return { x: Math.round(x), y: Math.round(opensUp ? button.top - TIP_GAP - size.height : button.bottom + TIP_GAP) };
}
function tipLine(text, look) { const line = document.createElement('span'); line.className = look; line.textContent = text; return line }
function showTip(element) {
  const [name, keys] = splitKeys(tipText(element)), island = document.querySelector('#isl'), wasShown = !!tipOf;
  tip.textContent = name;
  if (keys) { const mark = document.createElement('kbd'); mark.textContent = keys; tip.append(mark) }
  for (const [part, look] of [['tipAbout', 'about'], ['tipLeft', 'left']]) if (element.dataset[part]) tip.append(tipLine(element.dataset[part], look));
  // The size chosen in the settings scales the whole island.
  tip.style.zoom = island ? island.getBoundingClientRect().width / island.offsetWidth : 1;
  const { x, y } = tipPlace(element.getBoundingClientRect(), (island ?? document.body).getBoundingClientRect(), tip.getBoundingClientRect(), innerHeight);
  tip.classList.toggle('glides', wasShown);
  tip.style.transform = `translate(${x / tip.style.zoom}px, ${y / tip.style.zoom}px)`;
  tip.classList.add('on');
  tipOf = element;
  clearInterval(tipWatch); tipWatch = setInterval(followTip, TIP_CHECKED_EVERY_MS);
}
function hideTip() {
  clearTimeout(tipTimer); clearInterval(tipWatch);
  if (tipOf) tipHidAt = Date.now();
  tipOf = tipAsked = null;
  tip.classList.remove('on');
}
/* a redraw replaces the button with another just like it, or closes the view it was in */
function stillThere(element) {
  if (element.isConnected && !element.closest('.out')) return element;
  const next = tipTarget([...document.querySelectorAll(':hover')].at(-1));
  return next && tipText(next) === tipText(element) ? next : null;
}
function followTip() { const next = stillThere(tipOf); if (next) tipOf = next; else hideTip() }
function showAskedTip() { const next = stillThere(tipAsked); tipAsked = null; if (next) showTip(next) }
function askTip(element) {
  const text = element ? tipText(element) : '';
  if (text !== tipLeft) tipLeft = '';
  if (!text) return hideTip();
  if (tipLeft || element === tipOf || element === tipAsked) return;
  if (tipOf && tipText(tipOf) === text) { tipOf = element; return }
  if (tipAsked && tipText(tipAsked) === text) { tipAsked = element; return }
  clearTimeout(tipTimer);
  tipAsked = null;
  if (tipOf || Date.now() - tipHidAt < TIP_STAYS_WARM_MS) return showTip(element);
  tipAsked = element;
  tipTimer = setTimeout(showAskedTip, TIP_WAITS_MS);
}

/* the redraw after a click puts other elements under a pointer that did not move */
let tipPressedAt = '';
const pointerAt = ({ clientX, clientY }) => `${clientX},${clientY}`;
document.addEventListener('pointerover', event => { if (!tipLeft || pointerAt(event) !== tipPressedAt) askTip(tipTarget(event.target)) });
document.documentElement.addEventListener('pointerleave', hideTip);
document.addEventListener('pointerdown', event => { const pressed = tipTarget(event.target); hideTip(); tipHidAt = 0; tipPressedAt = pointerAt(event); tipLeft = pressed ? tipText(pressed) : '' }, true);
document.addEventListener('scroll', () => { if (tipOf) hideTip() }, true);
/* moving by keyboard names the button in focus; the focus the page gives by itself does not */
let tipKeyAt = 0;
document.addEventListener('keydown', () => { tipKeyAt = Date.now(); hideTip() }, true);
document.addEventListener('focusin', ({ target }) => { if (Date.now() - tipKeyAt < 200 && target.dataset?.tip) showTip(target) });
