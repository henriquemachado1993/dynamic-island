/* The part of the settings where the user sees, corrects, limits and forgets what Rick remembers. */

const LONGEST_MEMORY = 200, ALL_MEMORIES = 'memories';
/* 'about' the user, or the 'talks' of other days */
let memorySide = 'about';
/* the ids of the one about to be forgotten and of the one being written, with the text it had */
let forgetting = '', rewriting = null;
const memoryReach = ({ id, isOnlyHere }) => `<button class="reach${isOnlyHere ? ' is-here' : ''}" data-do="memoryhere:${esc(id)}" data-tip="${tr('rick.memory_reach')}">${tr(isOnlyHere ? 'rick.only_here' : 'rick.any_ai')}</button>`;
const forgetRow = ({ id, text }) => `<div class="row"><span class="g wrap">${tr('rick.forget_ask')}<small>${esc(text)}</small></span><button class="p fix" data-do="forgetnot">${tr('check.cancel')}</button><button class="p a fix" data-do="forgetnow:${esc(id)}">${tr('rick.forget')}</button></div>`;
const rewriteRow = ({ text }) => `<div class="row"><input class="field g" data-text="rickmemory" maxlength="${LONGEST_MEMORY}" value="${esc(text)}" aria-label="${tr('rick.memory_rewrite')}" autocomplete="off"><button class="p a fix" data-do="memorywritten">${tr('rick.memory_written')}</button></div>`;
const memoryRow = memory => forgetting === memory.id ? forgetRow(memory) : rewriting?.id === memory.id ? rewriteRow(memory)
  : `<div class="row"><button class="g wrap memory-text" data-do="memoryrewrite:${esc(memory.id)}" data-tip="${tr('rick.memory_rewrite')}">${esc(memory.text)}</button>${memoryReach(memory)}${bt('forget:' + esc(memory.id), 'x', tr('rick.forget'), 'n sm')}</div>`;
const forgetAllRow = () => (isDeleting(ALL_MEMORIES) ? deleteRow('forgetall', tr('rick.forget_all_ask')) : `<button class="row" data-do="confirm:delete-${ALL_MEMORIES}">${I('trash')}<span class="g">${tr('rick.forget_all')}<small class="wrap">${tr('rick.forget_all_hint')}</small></span></button>`);
function memoryRows() {
  const memories = newestMemories();
  return memories.length ? `<div class="card">${memories.map(memoryRow).join('')}</div><div class="hint">${tr('rick.only_here_hint')}</div>` : `<div class="row"><span class="g">${tr('rick.memory_none')}</span></div>`;
}
const learnsRow = () => inCard(rowSaying(tr('rick.learns'), tr('rick.learns_hint'), switchFor('ricklearns', cfg.rick.learns, tr('rick.learns'))) + computerRows());

/* one left empty was a slip: forgetting has its own button */
function endRewriting() {
  const memory = rewriting && memoryNamed(rewriting);
  if (memory && !memory.text.trim()) rickMemories.put({ ...memory, text: rewriting.text });
  rewriting = null;
  // A page with the caret in a field is not drawn again.
  view?.querySelector('[data-text="rickmemory"]')?.blur();
}
const aboutUser = () => learnsRow() + undoRow('set') + memoryRows();
RICK_PARTS.rickmemory = {
  opens() { forgetting = ''; openPastDay = ''; shorterPast = null; endRewriting(); readPast(); readComputer() },
  draw: () => partTitle(tr('rick.part_memory'), tr('rick.memory_hint')) + `<div class="memory-sides">${choiceOf('memoryside', [['about', tr('rick.side_about')], ['talks', tr('rick.side_talks')]], memorySide)}</div>` + (memorySide === 'about' ? aboutUser() : pastPart()) + inCard((memorySide === 'about' && rickMemories.all().length ? forgetAllRow() : '') + startOverRow())
};
HOLDS_OPEN.push(() => S.tab === 'set' && S.sub === 'rickmemory' && !!rewriting);
document.addEventListener('input', ({ target }) => {
  if (target.dataset?.text !== 'rickmemory' || !rewriting) return;
  rickMemories.put({ ...memoryNamed(rewriting), text: target.value });
  // The field already shows this: rebuilding it would lose the caret.
  html = V[key()]();
});
document.addEventListener('keydown', ({ target, key: pressed }) => { if (pressed === 'Enter' && target.dataset?.text === 'rickmemory') { A.memorywritten(); draw() } });
Object.assign(A, {
  memoryside(side) { endRewriting(); S.confirming = ''; memorySide = side },
  ricklearns() { saveRick({ learns: !cfg.rick.learns }) },
  forget(id) { endRewriting(); forgetting = id },
  forgetnot() { forgetting = '' },
  forgetnow(id) { forgetting = ''; offerUndo('set', tr('rick.forgotten'), forgetMemory(id)) },
  forgetall() { endRewriting(); S.confirming = ''; const putBack = rickMemories.all().map(({ id }) => forgetMemory(id)); offerUndo('set', tr('rick.all_forgotten'), () => putBack.forEach(act => act())) },
  memoryrewrite(id) { endRewriting(); forgetting = ''; rewriting = { id, text: memoryNamed({ id }).text }; draw(); typeIn('rickmemory') },
  memorywritten() { endRewriting() },
  memoryhere(id) { const memory = memoryNamed({ id }); rickMemories.put({ ...memory, isOnlyHere: !memory.isOnlyHere }) }
});
