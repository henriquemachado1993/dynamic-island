/* Orders that are typed: the line shows what was understood, and only Enter or the button does it. */

const UNDO_FOR_MS = 8000;
/* a sum always wins over a word that had to be fixed */
function typedCommand(text) {
  const read = text.trim() ? readCommand(text) : null;
  return read?.fixed && readQuestion(text, { decimal: decimalMark(), coin: ownCoin() }) ? null : read;
}
const commandHint = text => `<div class="row command"><small>${text}</small></div>`;
function commandBox(text) {
  const read = typedCommand(text);
  if (!read) return '';
  if (read.needs) return commandHint(tr('rick.needs_' + read.needs));
  const { icon, says } = ISLAND_ACTIONS[read.name], reason = whyNot(read);
  if (reason) return commandHint(esc(reason));
  const [what, detail] = says(read.input), fixed = read.fixed ? tr('rick.understood', { word: read.fixed }) : '';
  return `<div class="row command">${I(icon)}<span class="g"><b>${esc(what)}</b><small>${esc([detail, fixed].filter(Boolean).join(' · '))}</small></span>${rickReady() ? `<button class="p fix" data-do="askrick">${tr('rick.ask')}</button>` : ''}<button class="p a fix" data-do="docommand">${tr('rick.do')}</button></div>`;
}
/* returns whether the line was an order, even one that cannot be done now */
function doTyped() {
  const read = typedCommand(question);
  if (!read) return false;
  if (read.needs || whyNot(read)) return true;
  const { icon, says, run } = ISLAND_ACTIONS[read.name], [what, detail] = says(read.input);
  const typed = question.trim();
  tellOrder(typed, read);
  question = '';
  const field = view?.querySelector('[data-text="question"]');
  if (field) { field.value = ''; field.blur() }
  if (read.name === 'memory.keep') { rememberAtOnce(typed, read.input); return true }
  const undo = run(read.input);
  // What only shows a page or skips a song is its own answer.
  if (undo) flash('commanded', UNDO_FOR_MS, { icon, what, detail, undo }); else draw();
  return true;
}
N.commanded = ({ icon, what, detail }) => [I(icon), esc(what), esc(detail), `<button class="p fix" data-do="undocommand">${tr('common.undo')}</button>`, 380];
Object.assign(A, {
  docommand() { doTyped() },
  undocommand() { if (S.note?.k !== 'commanded') return; S.note.data.undo(); next() }
});
