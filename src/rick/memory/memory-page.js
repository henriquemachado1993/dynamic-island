/* The page where the user sees, limits and forgets what Rick remembers. */

let forgetting = '';
const memoryRow = ({ id, text, isOnlyHere }) => `<div class="card"><div class="row"><span class="g wrap">${esc(text)}</span>${bt('forget:' + esc(id), 'x', tr('rick.forget'), 'n sm')}</div>
  ${forgetting === id ? `<div class="row confirming"><span class="g wrap">${tr('rick.forget_ask')}</span><button class="p fix" data-do="forgetnot">${tr('check.cancel')}</button><button class="p a fix" data-do="forgetnow:${esc(id)}">${tr('rick.forget')}</button></div>` : toggle(tr('rick.only_here'), isOnlyHere, 'memoryhere:' + esc(id))}</div>`;
SUB.rickmemory = () => back(tr('rick.memory'), 'rick') + undoRow('set') + `<div class="hint">${tr('rick.memory_hint')}</div>` + rickMemories.all().sort((a, b) => b.changedAt - a.changedAt).map(memoryRow).join('');
Object.assign(A, {
  forget(id) { forgetting = id },
  forgetnot() { forgetting = '' },
  forgetnow(id) { forgetting = ''; offerUndo('set', tr('rick.forgotten'), forgetMemory(id)) },
  memoryhere(id) { const memory = memoryNamed({ id }); rickMemories.put({ ...memory, isOnlyHere: !memory.isOnlyHere }) }
});
