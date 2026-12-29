/* A redraw replaces what scrolls: keep each place, and keep a conversation at its end while the reader is there. */

const SCROLLING = '.pane, .talk, .aside, .cmd, .day-list';
const NEAR_END = 30;
const isAtEnd = box => box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END;
const holdScroll = root => [...root.querySelectorAll(SCROLLING)].map(box => ({ look: box.className, top: box.scrollTop, end: isAtEnd(box) }));
function restoreScroll(root, places) {
  [...root.querySelectorAll(SCROLLING)].forEach((box, i) => {
    const place = places?.[i]?.look.split(' ')[0] === box.classList[0] ? places[i] : null;
    const follow = box.classList.contains('talk') && !S.reading && (!place || place.end);
    if (follow) box.scrollTop = box.scrollHeight; else if (place) box.scrollTop = place.top;
  });
}
