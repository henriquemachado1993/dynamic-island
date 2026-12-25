/* When a permission can be answered: after it stood still under the pointer for a moment, and allowed only once all of
   it was in view. The check is in the answer itself, so it counts for the keyboard too. */

/* longer than a double click: the second one must not answer the request that just took the place of the first */
const ASK_SETTLES_IN_MS = 700;
const NEARLY_END = 4;
let asksInView = '', asksSettledAt = 0;
const seenWhole = new Set();

const hiddenLines = box => Math.max(1, Math.round((box.scrollHeight - box.clientHeight - box.scrollTop) / parseFloat(getComputedStyle(box).lineHeight)));
function guardAsk(card) {
  const id = +card.dataset.asking, box = card.querySelector('.ask-text'), more = card.querySelector('.ask-more');
  if (box.scrollHeight - box.clientHeight - box.scrollTop <= NEARLY_END) seenWhole.add(id);
  const isWhole = seenWhole.has(id);
  more.hidden = isWhole;
  if (!isWhole) more.textContent = tr('ask.more_lines', { n: hiddenLines(box) });
  card.querySelectorAll('.answers button').forEach(button => {
    const verdict = button.dataset.do.split(',')[1];
    if (!APPROVALS.includes(verdict)) return;
    button.disabled = !isWhole;
    const why = !isWhole ? tr('ask.read_first') : verdict === 'always' ? tr('agent.always_hint') : '';
    if (why) button.dataset.tip = why; else delete button.dataset.tip;
  });
}
/* called by draw(). Any change in what is asked may have moved the others, so all of them settle again. */
function guardAsks() {
  const cards = [...view.querySelectorAll('[data-asking]')], ids = cards.map(({ dataset }) => dataset.asking).join();
  if (ids !== asksInView) { asksInView = ids; asksSettledAt = Date.now() }
  cards.forEach(guardAsk);
}
const isInView = id => asksInView.split(',').includes(String(id));
function takesAnswer(id, verdict, now = Date.now()) {
  if (!isInView(id) || now - asksSettledAt < ASK_SETTLES_IN_MS) return false;
  return !APPROVALS.includes(verdict) || seenWhole.has(id);
}
document.addEventListener('scroll', ({ target }) => { if (target.matches?.('.ask-text')) guardAsk(target.closest('[data-asking]')) }, true);
Object.assign(A, {
  ask(choice) { const [id, verdict] = choice.split(','); if (takesAnswer(+id, verdict)) answerAgent(+id, verdict) },
  askmore(id) { const box = view.querySelector(`[data-asking="${id}"] .ask-text`); box.scrollBy({ top: box.clientHeight * 0.8, behavior: lessMotion.matches ? 'auto' : 'smooth' }) }
});
