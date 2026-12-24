/* A click elsewhere, or some seconds without the pointer, closes the island: someone is working. Not while a form is
   being filled with what has to be copied from another window, such as an address and a key. */

/* each part with such a form adds here how to tell that it is on screen */
const HOLDS_OPEN = [];
const isHeldOpen = () => S.exp === 'hub' && HOLDS_OPEN.some(isFilling => isFilling());

/* the window in front took the keyboard, or was clicked: it keeps the keyboard */
function closeForOther() {
  if (isHeldOpen()) return;
  S.lost = true; close(); S.lost = false;
}
/* opened by the shortcut, it closes when the keyboard goes away. Held open, it only stops using it. */
function loseKeys() {
  if (!isHeldOpen()) return closeForOther();
  S.keys = S.rec = false;
  invoke('focusable', { on: false, back: false });
  draw();
}
