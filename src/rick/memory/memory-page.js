/* The part of the settings where the user sees, limits and forgets what Rick remembers. */

let forgetting = '';
const memoryReach = ({ id, isOnlyHere }) => `<button class="reach${isOnlyHere ? ' is-here' : ''}" data-do="memoryhere:${esc(id)}" title="${tr('rick.memory_reach')}">${tr(isOnlyHere ? 'rick.only_here' : 'rick.any_ai')}</button>`;
const memoryRow = memory => forgetting === memory.id ? `<div class="row"><span class="g wrap">${tr('rick.forget_ask')}<small>${esc(memory.text)}</small></span><button class="p fix" data-do="forgetnot">${tr('check.cancel')}</button><button class="p a fix" data-do="forgetnow:${esc(memory.id)}">${tr('rick.forget')}</button></div>`
  : `<div class="row"><span class="g wrap">${esc(memory.text)}</span>${memoryReach(memory)}${bt('forget:' + esc(memory.id), 'x', tr('rick.forget'), 'n sm')}</div>`;
function memoryRows() {
  const memories = rickMemories.all().sort((a, b) => b.changedAt - a.changedAt);
  return memories.length ? `<div class="card">${memories.map(memoryRow).join('')}</div><div class="hint">${tr('rick.only_here_hint')}</div>` : `<div class="row"><span class="g">${tr('rick.memory_none')}</span></div>`;
}
RICK_PARTS.rickmemory = { opens() { forgetting = '' }, draw: () => partTitle(tr('rick.part_memory'), tr('rick.memory_hint')) + undoRow('set') + memoryRows() };
Object.assign(A, {
  forget(id) { forgetting = id },
  forgetnot() { forgetting = '' },
  forgetnow(id) { forgetting = ''; offerUndo('set', tr('rick.forgotten'), forgetMemory(id)) },
  memoryhere(id) { const memory = memoryNamed({ id }); rickMemories.put({ ...memory, isOnlyHere: !memory.isOnlyHere }) }
});
