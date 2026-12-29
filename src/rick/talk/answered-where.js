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
/* In the mode without limits, an open lock: what it means and how long it still lasts are under the pointer. The ball is
   red too, but a colour alone is not seen by everyone. */
Object.assign(P, { unlocked: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.700-1.500"/>' });
const freeMark = () => isFree() ? `<span class="free-mark" role="img" aria-label="${tr('rick.mode_free')}. ${freeLeftText()}" data-tip="${tr('rick.mode_free')}" data-tip-about="${tr('rick.mode_free_hint')}" data-tip-left="${freeLeftText()}">${I('unlocked')}</span>` : '';
/* the last line of what he shows, with the marks at the end of it, and what goes back to what was said before at the start */
function footWith(words, mark = '', back = '') {
  const marks = freeMark() + mark;
  return words || marks || back ? `<div class="rick-foot">${back}<div class="g">${words}</div>${marks}</div>` : '';
}
/* of an answer: where it came from, and the microphone */
const rickFoot = talk => footWith(sourceLine(talk) + earsLine(), placeMark(talk), threadButton());
