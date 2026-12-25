/* What the island did without any AI, such as "timer 20 min café", is part of the conversation too: "make it 10" may come
   next, and that goes to one. It is sent only with the next request. */

/* the text of these was written to be kept, not to be told */
const TOLD_WITHOUT_TEXT = { 'note.create': '(wrote a note, whose text you were not told)', 'memory.keep': '(told you something to remember)' };
function tellOrder(text, { name, input }) {
  if (!rickReady()) return;
  const isPrivate = name in TOLD_WITHOUT_TEXT;
  invoke('rick_tell_order', { order: { words: isPrivate ? TOLD_WITHOUT_TEXT[name] : text, now: nowForRick(), name, input: isPrivate ? {} : input, main: mindsInUse()[0], past: pastChoice() } });
}
