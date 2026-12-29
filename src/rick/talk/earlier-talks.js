/* What was said to Rick before what is on screen: the talks of today, whole, and before them the ones Rust keeps in a file
   (rick-past.js), where an answer that could repeat something read from outside is left out. */

const TALKS_KEPT_HERE = 50, TALKS_HERE_FOR_MS = 86400000;
/* a talk is noted here and in the file at slightly different moments */
const SAME_MOMENT_MS = 2000;
let talksHere = [];
const beganAt = talk => talk.askedAt ?? talk.doneAt;
const isSameTalk = (talk, id) => id >= beganAt(talk) - SAME_MOMENT_MS && id <= talk.doneAt + SAME_MOMENT_MS;

/* one the user went on speaking over is asked again with all the words */
function keepTalk(talk) {
  if (talk?.stage !== 'done' || talk.unheard || talk.told.unheard || talksHere.includes(talk)) return;
  talksHere = [...talksHere, talk].filter(({ doneAt }) => Date.now() - doneAt < TALKS_HERE_FOR_MS).slice(-TALKS_KEPT_HERE);
}
/* another request takes the place of the last one */
function beginTalk(talk) { keepTalk(rickTalk); return rickTalk = talk }
/* what is deleted from the file, or all of it without `ids`, is not here either */
function dropTalksHere(ids) {
  const isGone = talk => !ids || ids.some(id => isSameTalk(talk, id));
  talksHere = talksHere.filter(talk => !isGone(talk));
  if (rickTalk?.stage === 'done' && isGone(rickTalk)) rickTalk = null;
}

/* the oldest first: { at, user, say, more, deeds }, with `say` ready for the page and each deed as [what, detail] */
const talkFromHere = ({ text, told, acts, ...talk }) => ({
  at: localTime(beganAt({ text, ...talk })), user: text, say: isToldByActs(told, acts) ? '' : rickSays(told), more: hasMore(told) ? told.more : null,
  deeds: acts.map(({ what, detail, isUndone }) => [what, isUndone ? tr('rick.undone') : detail])
});
const talkFromFile = ({ at, user, you, done }) => ({ at, user, say: esc(you), more: null, deeds: done.map(pastDeed).filter(Boolean).map(deed => [deed, '']) });
function earlierTalks() {
  const here = talksHere.filter(talk => talk !== rickTalk), [oldest] = [...here, ...(rickTalk ? [rickTalk] : [])];
  const before = oldest ? beganAt(oldest) - SAME_MOMENT_MS : Infinity;
  const inFile = cfg.rick.keepsPast ? (pastTalks ?? []).filter(({ id }) => id < before).reverse() : [];
  return [...inFile.map(talkFromFile), ...here.map(talkFromHere)];
}
/* the file is read only when they are asked for, so until then there may be some */
const mayHaveEarlier = () => (cfg.rick.keepsPast && !pastTalks) || earlierTalks().length > 0;
