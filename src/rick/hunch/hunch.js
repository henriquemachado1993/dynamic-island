/* The step before the AI: what the island understands by itself, with the small model the user downloaded. Without one, or
   when it is not sure, everything goes on as before. */

cfg.rick.hunch ??= '';
const HUNCH_NAMES = { e5: 'e5-base', gemma: 'EmbeddingGemma' };
/* the other modes ask before each step, and only the door in Rust knows how */
const HUNCH_MODES = ['auto', 'files', 'free'];
const usesHunch = () => cfg.rick.on && !!cfg.rick.hunch && HUNCH_MODES.includes(modeInUse());
/* starting it takes a moment, so it opens while the user still speaks or types */
const WAKES_HUNCH_AGAIN_MS = 5000;
let hunchWokenAt = 0;
function wakeHunch() {
  if (!usesHunch() || Date.now() - hunchWokenAt < WAKES_HUNCH_AGAIN_MS) return;
  hunchWokenAt = Date.now();
  invoke('rick_hunch_open', { id: cfg.rick.hunch });
}
function sleepHunch() { if (cfg.rick.hunch) { hunchWokenAt = 0; invoke('rick_hunch_close') } }
/* the answer to what he has just asked belongs to that conversation */
const ANSWERS_WITHIN_MS = 60000;
const isAnsweringRick = () => !!rickTalk?.told?.say?.trim().endsWith('?') && Date.now() - rickTalk.doneAt < ANSWERS_WITHIN_MS;

/* shown as any other answer, and it says that no AI was used */
function showHunch(text, isSpoken, { say = '', rows = [], acts = [] }) {
  dropRickNotice('rickdone');
  const talk = beginTalk({ text, stage: 'done', by: '', acts, ask: null, isSpoken, wasAsked: true, doneAt: Date.now(), told: { say, more: { show: '', rows }, by: '', refused: false, fail: null } });
  threadToEnd();
  isRickTyped = false; S.exp = 'rick'; foldLater(); draw();
  if (isSpoken) tellAloud(say ? talk : { ...talk, told: { ...talk.told, say: acts.map(({ what, detail }) => [what, detail].filter(Boolean).join(', ')).join('. ') } });
}
/* for an answer that takes some seconds to be measured */
function thinkHere(text, isSpoken) {
  dropRickNotice('rickdone');
  beginTalk({ text, stage: 'thinking', by: '', acts: [], ask: null, told: null, isSpoken, wasAsked: true, askedAt: Date.now() });
  threadToEnd();
  isRickTyped = false; S.exp = 'rick'; draw();
}
/* the AI hears only that it was done or answered, and never what was found */
const tellHunch = (text, name, input = {}) => tellOrder(text, { name, input });

async function doHunch(text, words, intent, isSpoken) {
  if (HUNCH_ANSWERS[intent]) { const say = await HUNCH_ANSWERS[intent](words, { text, thinks: () => thinkHere(text, isSpoken) }); return say == null ? null : typeof say === 'string' ? { say } : say }
  const order = HUNCH_ORDERS[intent]?.(words);
  if (!order || whyNot(order)) return null;
  const { icon, says, run } = ISLAND_ACTIONS[order.name], [what, detail] = says(order.input);
  return { acts: [{ icon, what, detail, undo: await run(order.input) }], order };
}
/* Returns whether it was answered here. */
async function takesHunch(text, isSpoken) {
  if (!usesHunch() || isAnsweringRick()) return false;
  const guess = await invoke('rick_hunch', { text }), words = plainSentence(text);
  if (!guess?.is_sure || isDoubtful(guess.intent, words)) return false;
  let done;
  // Whatever goes wrong here, he does not stay thinking.
  try { done = await doHunch(text, words, guess.intent, isSpoken) } catch (reason) { console.error('hunch', guess.intent, reason); done = rickBusy() ? { say: tr('hunch.not_measured') } : null }
  if (!done) return false;
  if (rickBusy() && rickTalk.isStopped) done = { say: tr('rick.fail_stopped') };
  tellHunch(text, done.order?.name ?? guess.intent, done.order?.input);
  // It opened a tab, which is its own answer.
  if (guess.intent !== 'tab.open') showHunch(text, isSpoken, done);
  draw();
  return true;
}
async function askHereFirst(text, isSpoken = false) {
  if (rickBusy()) return;
  if (await opensAtOnce(text, isSpoken) || await clicksAtOnce(text, isSpoken) || await takesHunch(text, isSpoken)) return;
  if (!rickReady()) return void (isSpoken ? hintEars(tr('rick.voice_no_ai', { text }), true) : sayAtOnce(text, tr('rick.voice_no_ai', { text })));
  return askRick(text, isSpoken);
}
const mainMindName = () => { const [main] = mindsInUse(); return main && mindName(main.id) };
