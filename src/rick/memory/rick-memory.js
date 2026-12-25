/* What Rick remembers about the user for good: what they ask him to, and what he notices by himself while they talk. What
   he may keep is decided in Rust (memories.rs), which never lets in what was read from outside. */

const rickMemories = collection('rickmemory');
/* the AI is told a short id, and answers with it */
const SHORT_ID = 8, MOST_SENT = 300;
const memoryNamed = ({ id }) => id ? rickMemories.find(id) ?? rickMemories.all().find(memory => memory.id.startsWith(id)) : undefined;
const newestMemories = () => rickMemories.all().sort((a, b) => b.changedAt - a.changedAt);
/* { id, text, isOnlyHere, isAsked }, the newest first. Rust picks what fits. Those from before he noticed anything were all asked for. */
const memoriesToTell = () => newestMemories().slice(0, MOST_SENT).map(({ id, text, isOnlyHere, isAsked = true }) => ({ id: id.slice(0, SHORT_ID), text, is_only_here: !!isOnlyHere, is_asked: isAsked }));
function forgetMemory(id) { const memory = memoryNamed({ id }); rickMemories.remove(memory.id); return () => rickMemories.put(memory) }

const sameMemory = text => rickMemories.all().find(memory => memory.text.toLowerCase() === text.toLowerCase());
/* `replaces` is the one it corrects, such as the city where the user used to live */
function keepMemory({ text, replaces, isOnlyHere, isAsked }) {
  const before = memoryNamed({ id: replaces }), same = sameMemory(text);
  if (same) { if (isAsked && same.isAsked === false) rickMemories.put({ ...same, isAsked }); return }
  if (before) rickMemories.put({ ...before, text, isOnlyHere: before.isOnlyHere || isOnlyHere, isAsked: before.isAsked !== false || isAsked });
  else rickMemories.add({ text, isOnlyHere, isAsked });
}
/* what he noticed in a request, in silence: it is all in the settings */
function keepLearned({ learned = [], is_only_here = false }) {
  if (cfg.rick.learns) learned.forEach(({ text, replaces }) => keepMemory({ text, replaces, isOnlyHere: is_only_here, isAsked: false }));
}

Object.assign(ISLAND_ACTIONS, {
  'memory.keep': { level: 1, icon: 'memory', isSilent: true, says: ({ text }) => [tr('rick.remembered'), text], run({ text, replaces }) { keepMemory({ text, replaces, isOnlyHere: false, isAsked: true }); return null } },
  'memory.forget': { level: 3, icon: 'memory', blocked: missing(memoryNamed), says: input => [memoryNamed(input)?.text ?? goneText(), tr('rick.memory')], run: ({ id }) => forgetMemory(id) }
});
P.memory = '<path d="M7 4h10v16l-5-3.500L7 20z"/>';

/* "lembra que eu moro em Recife", understood without any AI */
async function rememberAtOnce(text, input, isSpoken) {
  const isSecret = await invoke('rick_is_secret', { text: input.text });
  if (!isSecret) keepMemory({ ...input, isOnlyHere: false, isAsked: true });
  sayAtOnce(text, tr(isSecret ? 'rick.keeps_no_password' : 'rick.will_remember'), isSpoken);
}
