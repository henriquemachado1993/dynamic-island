/* Where a request was understood: a small computer when it was here, a cloud when it was an AI of the internet. It says no
   more than that until the pointer stops on it. */

const LOCAL_MINDS = ['ollama'];
/* [icon, what it says], or null when nobody answered */
function answeredWhere({ told, acts, ownWords }) {
  if (told.fail || told.refused || (!told.say && !acts.length)) return null;
  const { by } = told, ai = by && mindName(by);
  if (!by) return ['local', mainMindName() ? tr('rick.here_without', { ai: mainMindName() }) : tr('rick.here')];
  if (LOCAL_MINDS.includes(by)) return ['local', tr('rick.here_by', { ai })];
  return ['cloud', tr(ownWords ? 'rick.cloud_but_read_here' : 'rick.cloud_by', { ai })];
}
const placeMark = talk => {
  const where = answeredWhere(talk);
  return where ? `<span class="answered-where" role="img" aria-label="${esc(where[1])}" data-tip="${esc(where[1])}">${I(where[0])}</span>` : '';
};
/* the last line of an answer: where it came from, the microphone, and the mark at the end of it */
function rickFoot(talk) {
  const inside = `<div class="g">${sourceLine(talk)}${earsLine()}</div>${placeMark(talk)}`;
  return inside === '<div class="g"></div>' ? '' : `<div class="rick-foot">${inside}</div>`;
}
