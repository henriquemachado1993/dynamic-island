/* The conversation with Rick from its beginning, opened by the user over the last answer: what was said before is above. */

const TALKS_AT_ONCE = 30;
let isThreadOpen = false, isThreadOpening = false, talksShown = TALKS_AT_ONCE;

const saidByUser = text => `<div class="by-user">${esc(text)}</div>`;
const earlierDeed = ([what, detail]) => `<div class="deed">${I('ok')}<span>${esc([what, detail].filter(Boolean).join(' · '))}</span></div>`;
const earlierMore = more => more ? (more.rows.length ? toldRows(more.rows) : '') + (more.show ? `<div class="told-text">${esc(more.show)}</div>` : '') : '';
function earlierTalk({ user, say, more, deeds }) {
  const answer = (say ? `<div class="by-rick">${say}</div>` : '') + earlierMore(more) + deeds.map(earlierDeed).join('');
  return saidByUser(user) + (answer || `<div class="by-rick left-out">${tr('rick.answer_left_out')}</div>`);
}
/* the day is said once, with the hour it began */
function threadOf(talks) {
  let day = '';
  return talks.map(talk => {
    const isAnotherDay = talk.at.slice(0, 10) !== day;
    day = talk.at.slice(0, 10);
    return (isAnotherDay ? `<div class="thread-day">${pastDayName(day)}, ${talk.at.slice(11, 16)}</div>` : '') + earlierTalk(talk);
  }).join('');
}
function earlierPart() {
  const talks = earlierTalks(), hidden = talks.length - talksShown;
  if (!talks.length) return `<div class="thread-day">${tr('rick.no_earlier')}</div>`;
  return (hidden > 0 ? `<button class="p fix older" data-do="oldertalks">${tr('rick.older_talks')}</button>` : '') + threadOf(talks.slice(-talksShown));
}

const threadButton = () => isThreadOpen ? `<button class="thread-fold" data-do="foldthread">${I('fewer')}${tr('rick.only_last')}</button>` : mayHaveEarlier() ? `<button class="thread-fold" data-do="openthread">${I('earliertalks')}${tr('rick.earlier')}</button>` : '';
/* where there is only one line, and no foot */
const threadIcon = () => mayHaveEarlier() ? bt('openthread', 'earliertalks', tr('rick.earlier_talks'), 'n sm') : '';
/* `last` is the talk going on, and `below` where it goes on */
const threadView = (tools, last, foot, below) => rickView(400, `<div class="rick-line">${ballPlace()}<b class="g">${tr('rick.talk')}</b>${tools}</div><div class="rick-thread" tabindex="0" aria-label="${tr('rick.talk')}">${earlierPart()}${last}</div>${foot}${below}`);

/* A field in use keeps the view from being drawn again, so it is left for a moment. What was typed stays. */
async function redrawTyping() {
  const field = typing() ? document.activeElement : null, caret = field?.selectionStart;
  field?.blur();
  draw();
  if (field) (await typeIn('question'))?.setSelectionRange(caret, caret);
}
async function openThread() {
  if (isThreadOpen || isThreadOpening) return;
  isThreadOpening = true;
  if (cfg.rick.keepsPast) await readPast();
  isThreadOpening = false;
  if (S.exp !== 'rick' || rickTalk?.ask) return;
  isThreadOpen = true; talksShown = TALKS_AT_ONCE;
  redrawTyping();
}
/* a new request is seen, wherever the user was reading */
function threadToEnd() { const thread = view?.querySelector('.rick-thread'); if (thread) thread.scrollTop = thread.scrollHeight }
function showOlderTalks() {
  const before = view.querySelector('.rick-thread'), fromEnd = before.scrollHeight - before.scrollTop;
  talksShown += TALKS_AT_ONCE; draw();
  const after = view.querySelector('.rick-thread');
  after.scrollTop = after.scrollHeight - fromEnd;
}
WHEN_CLOSED.push(() => { isThreadOpen = false });

/* Rolling up over the last answer opens it. Before the volume, which the wheel changes elsewhere. */
isl.addEventListener('wheel', event => {
  if (S.exp !== 'rick' || isThreadOpen || rickTalk?.ask || event.target.closest(SCROLLING) || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !mayHaveEarlier()) return;
  event.stopPropagation();
  if (event.deltaY < 0) openThread();
}, { capture: true, passive: true });
Object.assign(P, { earliertalks: '<path d="M6 14.500l6-6 6 6"/>', fewer: '<path d="M6 9.500l6 6 6-6"/>' });
Object.assign(A, { openthread() { openThread() }, foldthread() { isThreadOpen = false }, oldertalks() { showOlderTalks() } });
