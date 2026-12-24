/* What Rick remembers for good. Only what the user tells him to: nothing read elsewhere gets here (gate.rs). */

const rickMemories = collection('rickmemory');
const MOST_TOLD = 60;
/* { id, text, is_only_here }: the newest ones go with a request */
const memoriesToTell = () => rickMemories.all().sort((a, b) => b.changedAt - a.changedAt).slice(0, MOST_TOLD).map(({ id, text, isOnlyHere }) => ({ id, text, is_only_here: !!isOnlyHere }));
const memoryNamed = ({ id }) => rickMemories.find(id);
function forgetMemory(id) { const memory = memoryNamed({ id }); rickMemories.remove(id); return () => rickMemories.put(memory) }

Object.assign(ISLAND_ACTIONS, {
  'memory.keep': { level: 1, icon: 'memory', says: ({ text }) => [tr('rick.remembered'), text], run({ text }) { const { id } = rickMemories.add({ text, isOnlyHere: false }); return () => rickMemories.remove(id) } },
  'memory.forget': { level: 3, icon: 'memory', blocked: missing(memoryNamed), says: input => [memoryNamed(input)?.text ?? goneText(), tr('rick.memory')], run: ({ id }) => forgetMemory(id) }
});
P.memory = '<path d="M7 4h10v16l-5-3.500L7 20z"/>';
