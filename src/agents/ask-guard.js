/* When a permission can be answered: after it stood still under the pointer for a moment. The check is in the answer
   itself, so it counts for the keyboard too. */

/* longer than a double click: the second one must not answer the request that just took the place of the first */
const ASK_SETTLES_IN_MS = 700;
let asksInView = '', asksSettledAt = 0;

/* called by draw(). Any change in what is asked may have moved the others, so all of them settle again. */
function guardAsks() {
  const ids = [...view.querySelectorAll('[data-asking]')].map(({ dataset }) => dataset.asking).join();
  if (ids !== asksInView) { asksInView = ids; asksSettledAt = Date.now() }
}
const isInView = id => asksInView.split(',').includes(String(id));
const takesAnswer = (id, now = Date.now()) => isInView(id) && now - asksSettledAt >= ASK_SETTLES_IN_MS;
Object.assign(A, {
  ask(choice) { const [id, verdict] = choice.split(','); if (takesAnswer(+id)) answerAgent(+id, verdict) }
});
