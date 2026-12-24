/* A request to Rick, from what was typed to the answer. Rust talks to the AI and decides what has to be asked
   (src-tauri/src/rick); this says what was asked for, does each action when told to, and shows how it goes. */

/* { text, stage: 'thinking' | 'asking' | 'done', by, acts, ask, told } */
let rickTalk = null;
const RICK_TOLD_MS = 9000, WAKES_AGAIN_MS = 240000;
RANK.rickdone = 2; RANK.rickask = 4;
const rickBusy = () => !!rickTalk && rickTalk.stage !== 'done';

/* `isSpoken`: he was talked to, so he also answers aloud */
async function askRick(text, isSpoken = false) {
  if (!text.trim() || rickBusy()) return;
  const talk = rickTalk = { text: text.trim(), stage: 'thinking', by: mindsInUse()[0]?.id ?? '', acts: [], ask: null, told: null, isSpoken };
  S.exp = 'rick'; draw();
  await readRadios();
  const told = await invoke('rick_ask', { request: {
    text: talk.text, now: nowForRick(), language: tr('language.name'),
    mode: cfg.rick.mode, choices: mindsInUse(), may_leave: cfg.rick.leaves, memories: memoriesToTell()
  } });
  talk.told = told ?? { say: '', by: talk.by, refused: false, fail: 'offline' };
  talk.stage = 'done'; talk.ask = null;
  // Closed meanwhile, he tells it as a notice.
  if (S.exp !== 'rick') flash('rickdone', RICK_TOLD_MS); else draw();
  if (isSpoken) sayAloud(rickWords(talk.told));
}
const HEARD_FROM_RICK = {
  thinking({ details }) { rickTalk.by = details },
  ask({ ticket, details: { items, is_deleting, has_read_outside, starts_in } }) { rickTalk.ask = { ticket, items, isDeleting: is_deleting, hasReadOutside: has_read_outside, startsAt: starts_in ? Date.now() + starts_in * 1000 : 0 }; if (starts_in) countDownRick(ticket); if (rickTalk.isSpoken) askAloud(rickTalk.ask) },
  closed({ ticket }) { if (rickTalk.ask?.ticket === ticket) { rickTalk.ask = null; dropRickNotice() } },
  check({ ticket, details }) { invoke('rick_reply', { ticket, value: details.map(checkForRick) }) },
  did({ details }) { rickTalk.acts.push(computerAct(details)) },
  async run({ ticket, details }) { invoke('rick_reply', { ticket, value: await doForRick(details, rickTalk.acts) }) }
};
listen('rick', async told => {
  if (!rickTalk) return;
  await HEARD_FROM_RICK[told.kind](told);
  if (!rickBusy()) return;
  rickTalk.stage = rickTalk.ask ? 'asking' : 'thinking';
  // A question never waits out of sight.
  if (rickTalk.ask) S.exp = 'rick';
  draw();
});
/* closed with a question open, it stays as a notice until answered; sending that away is a no */
WHEN_CLOSED.push(() => { if (rickTalk?.ask) flash('rickask', 0) });
SENT_AWAY.rickask = () => { if (rickTalk?.ask) answerRick(false) };
function dropRickNotice() {
  waiting = waiting.filter(({ k }) => k !== 'rickask');
  if (S.note?.k === 'rickask') next();
}
function answerRick(isYes) {
  const { ticket } = rickTalk.ask;
  rickTalk.ask = null; dropRickNotice(); rickTalk.stage = 'thinking';
  invoke('rick_reply', { ticket, value: isYes });
}

/* without questions, the computer still waits some seconds before it turns off */
const secondsLeft = ({ startsAt }) => Math.max(0, Math.ceil((startsAt - Date.now()) / 1000));
function countDownRick(ticket) {
  setTimeout(() => {
    const ask = rickTalk?.ask;
    if (ask?.ticket !== ticket) return;
    if (secondsLeft(ask)) { draw(); countDownRick(ticket) } else { answerRick(true); draw() }
  }, 1000);
}

let wokenAt = 0;
/* starting the AI is most of the wait, so it opens while the user still types */
function wakeRick() {
  if (Date.now() - wokenAt < WAKES_AGAIN_MS || rickBusy()) return;
  wokenAt = Date.now();
  invoke('rick_wake', { choice: mindsInUse()[0] });
}
/* under the line of the first tab, for what is neither a sum nor an order */
function rickOffer(text) {
  if (!rickReady() || text.trim().length < 3) return '';
  wakeRick();
  return `<div class="row command">${orb(false)}<span class="g"><b>${tr('rick.ask')}</b><small>${tr('rick.sent_to', { ai: mindName(mindsInUse()[0].id) })}</small></span><button class="p a fix" data-do="askrick">${tr('rick.send')}</button></div>`;
}
/* returns whether he took what is typed in the line */
function giveToRick() {
  const text = question;
  if (!rickReady() || !text.trim()) return false;
  question = '';
  const field = view?.querySelector('[data-text="question"]');
  if (field) { field.value = ''; field.blur() }
  askRick(text);
  return true;
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset.text !== 'rick' || !e.target.value.trim()) return;
  const text = e.target.value;
  e.target.value = ''; e.target.blur();
  askRick(text);
});
document.addEventListener('focusin', e => { if (e.target.dataset?.text === 'rick' && rickReady()) wakeRick() });
Object.assign(A, {
  askrick() { giveToRick() },
  // The same lock of the agents' permissions: a double click, or an unread list, answers nothing.
  rickanswer(choice) { const [ticket, verdict] = choice.split(','); if (rickTalk?.ask?.ticket === +ticket && takesAnswer(rickAskId(+ticket), verdict)) answerRick(verdict === 'allow') },
  rickstop() { invoke('rick_stop') },
  async rickundo(at) {
    const act = rickTalk.acts[at], undo = act.undo;
    act.undo = null;
    // Only what is done in Rust says that it did not work, such as a file that changed since.
    if (await undo() === false) act.isStuck = true; else act.isUndone = true;
    draw();
  },
  rick() { S.exp = 'rick' }
});
