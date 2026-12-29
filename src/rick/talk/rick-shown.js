/* When the view of Rick opens and when it leaves. A click on his ball opens it and the microphone with it; once he has
   answered and nobody is using it, the island goes back to its size, and the last answer is one click away. */

const FOLDS_AFTER_MS = 5000, READS_LETTER_MS = 60, LOOKS_AGAIN_MS = 1000, LAST_ANSWER_KEPT_MS = 300000;
/* his line is a field, for when speaking is not possible */
let isRickTyped = false, foldTimer = 0;

const isAnswerRecent = () => rickBusy() || (!!rickTalk && Date.now() - rickTalk.doneAt < LAST_ANSWER_KEPT_MS);
/* a question, a problem to solve, or an answer that takes time to read never leaves by itself */
const waitsForHand = () => rickBusy() || !!rickTalk?.told?.fail || hasMore(rickTalk?.told) || isThreadOpen;
const isRickUsed = () => isl.matches(':hover') || !!S.keys || (typing() && document.hasFocus()) || !!question || (!!rickEars && rickEars.stage !== 'listening');
function foldLater(wait = FOLDS_AFTER_MS + (rickTalk?.told?.say?.length ?? 0) * READS_LETTER_MS) {
  clearTimeout(foldTimer);
  foldTimer = setTimeout(() => {
    if (S.exp !== 'rick' || (waitsForHand() && !isRickTyped)) return;
    if (isRickUsed()) foldLater(LOOKS_AGAIN_MS); else close();
  }, wait);
}
/* with the microphone closed and nothing to read, there is nothing to show */
const leaveEmptyRick = () => { if (S.exp === 'rick' && !rickTalk && !isRickTyped) S.exp = null };
function showRick() {
  if (!isAnswerRecent()) { keepTalk(rickTalk); rickTalk = null }
  isRickTyped = false; S.exp = 'rick'; foldLater();
}
WHEN_CLOSED.push(() => { question = ''; isRickTyped = false });

Object.assign(A, {
  async rickball() {
    if (S.exp === 'rick' && rickEars) return closeEars();
    if (rickEars || rickBusy()) return showRick();
    if (!rickVoice) await readRickVoice();
    if (rickVoice?.is_here) A.rickears(); else A.ricktype();
    draw();
  },
  ricktype() {
    isRickTyped = true; S.exp = 'rick';
    if (rickEars) closeEars();
    foldLater(); draw(); typeIn('question');
  },
  rickshut() { close() }
});
