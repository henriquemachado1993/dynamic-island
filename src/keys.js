/* Using the island by keyboard, after a shortcut (shortcuts.js) opens it: arrows move, Enter presses, Backspace goes back, Esc leaves. */

let keysAt = 0;
function useKeys() {
  S.keys = true; keysAt = Date.now();
  invoke('focusable', { on: true, back: false });
}
/* called by draw(): closing the island gives the keyboard back to the app that had it */
function leaveKeys() {
  if (!S.keys || S.exp) return;
  S.keys = S.rec = false;
  invoke('focusable', { on: false, back: !S.lost });
}
window.addEventListener('blur', () => setTimeout(() => {
  if (S.keys && !document.hasFocus() && Date.now() - keysAt > 400) { S.lost = true; close(); S.lost = false }
}, 100));

/* ---------- moving the focus ---------- */
const reachable = () => [...isl.querySelectorAll('.view:not(.out) :is(button, input, textarea, [tabindex]), .strip:not([hidden]) button')]
  .filter(e => !e.disabled && e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
const nameOfField = e => ['do', 'in', 'app', 'text', 'name'].map(k => e.dataset[k] ?? '').join('|');
function focusStart() { (view.querySelector('[aria-selected=true], .b.on, .p.a') ?? reachable()[0])?.focus() }
/* a redraw replaces the elements: note which one had the focus and find its successor */
function holdFocus() {
  const e = document.activeElement, all = reachable(), i = all.indexOf(e);
  return i < 0 ? null : { name: nameOfField(e), i };
}
function restoreFocus(held, fresh) {
  const all = reachable();
  if (all.includes(document.activeElement)) return;
  const same = held && all.find(e => nameOfField(e) === held.name);
  if (same) same.focus(); else if (fresh || !held) focusStart(); else all[Math.min(held.i, all.length - 1)]?.focus();
}
function goBack() {
  if (S.exp !== 'hub') return A.hub();
  if (S.sub) S.sub = ''; else LEAVE_PAGE[S.tab]?.();
}
function nearest(from, dir) {
  const a = from.getBoundingClientRect(), side = dir === 'ArrowLeft' || dir === 'ArrowRight', ahead = dir === 'ArrowRight' || dir === 'ArrowDown';
  const [s, e, cs, ce] = side ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right'];
  let best = null, least = Infinity;
  for (const el of reachable()) {
    if (el === from) continue;
    const b = el.getBoundingClientRect(), far = ahead ? b[s] - a[e] : a[s] - b[e];
    if (far < -4) continue;
    const gap = Math.max(0, b[cs] - a[ce], a[cs] - b[ce]);
    // Sideways stays on the same line.
    if (side && gap > 0) continue;
    const off = Math.abs((b[cs] + b[ce]) - (a[cs] + a[ce])) / 2, cost = far * 4 + gap * 2 + off * (side ? 1 : 0.25);
    if (cost < least) { least = cost; best = el }
  }
  return best;
}
document.addEventListener('keydown', e => {
  if (!S.keys || S.rec || e.ctrlKey || e.altKey || e.metaKey) return;
  const el = document.activeElement, field = el.matches('[data-text]'), slider = el.matches('input[type=range]');
  if (e.key.startsWith('Arrow')) {
    const side = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (side && (field || slider)) return;
    // Inside the notes the arrows move the caret, and only leave from the very beginning or end.
    if (el.matches('textarea') && !(e.key === 'ArrowUp' ? el.selectionEnd === 0 : el.selectionStart === el.value.length)) return;
    e.preventDefault();
    if (!reachable().includes(el)) return focusStart();
    let to = nearest(el, e.key);
    if (!to) return;
    // Coming from the content, the row of tabs is entered at the open one.
    if (!side && to.matches('[role=tab]')) to = view.querySelector('[aria-selected=true]') ?? to;
    to.focus(); to.scrollIntoView({ block: 'nearest' });
    if (side && to.matches('[role=tab]')) { A.tab(to.dataset.do.slice(4)); draw() }
  } else if (field) return;
  else if ((e.key === 'Enter' || e.key === ' ') && el.matches('[tabindex]')) { e.preventDefault(); el.click() }
  else if (e.key === 'Backspace') { e.preventDefault(); goBack(); draw() }
  else if (/^[1-9]$/.test(e.key) && S.exp === 'hub') { const t = orderedTabs()[e.key - 1]; if (t) { view.querySelector(`[data-do="tab:${t[0]}"]`)?.focus(); A.tab(t[0]); draw() } }
});
