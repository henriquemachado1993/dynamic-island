/* A request to Rick, from what was typed to the answer. Rust talks to the AI and decides what has to be asked
   (src-tauri/src/rick); this says what was asked for, does each action when told to, and shows how it goes. */

/* { text, stage: 'thinking' | 'asking' | 'done', by, acts, ask, told, doneAt } */
let rickTalk = null;
/* from here on he says that he is still at it */
const TAKES_LONG_MS = 8000;
const RICK_TOLD_MS = 9000, WAKES_AGAIN_MS = 240000;
RANK.rickdone = 2; RANK.rickask = 4;
const rickBusy = () => !!rickTalk && rickTalk.stage !== 'done';

/* `isSpoken`: he was talked to, so he also answers aloud */
async function askRick(text, isSpoken = false) {
  if (!text.trim() || rickBusy()) return;
  if (asksToForget(text)) return forgetTalk(text.trim(), isSpoken);
  const talk = beginTalk({ text: text.trim(), stage: 'thinking', by: mindsInUse()[0]?.id ?? '', acts: [], ask: null, told: null, isSpoken, askedAt: Date.now() });
  threadToEnd();
  // The last answer may still be on the screen as a notice, and there is none any more.
  dropRickNotice('rickdone');
  if (isSpoken) breakSilence(talk);
  isRickTyped = false; S.exp = 'rick'; draw();
  setTimeout(() => { if (rickTalk === talk && rickBusy()) draw() }, TAKES_LONG_MS);
  await Promise.all([readRadios(), forgettingTalk]);
  // Given up before it went out, it never does.
  const askedAt = Date.now(), told = talk.isStopped ? { say: '', by: '', refused: false, fail: 'stopped' } : await invoke('rick_ask', { request: {
    text: talk.text, now: nowForRick(), language: tr('language.name'),
    mode: cfg.rick.mode, choices: mindsInUse(), may_leave: cfg.rick.leaves, memories: memoriesToTell(), learns: cfg.rick.learns, past: pastChoice(), knows_pc: cfg.rick.knowsPc, opens: namesTaught(), sees: cfg.rick.sees, instructions: instructionsToTell(), connections: connectionsToTell()
  } });
  // What changed in a system since the user chose is waiting for them in the settings.
  told?.changed?.forEach(lookAtConnection);
  if (told) keepLearned(told);
  talk.told = told ?? { say: '', by: talk.by, refused: false, fail: 'offline' };
  // Read by the island itself: the AI never had it.
  if (talk.ownWords && !talk.told.fail && !talk.told.refused) talk.told = { ...talk.told, say: [talk.told.say, talk.ownWords].filter(Boolean).join(' ') };
  learnFromOpening(talk);
  talk.aiTook = Date.now() - askedAt; talk.stage = 'done'; talk.ask = null; talk.doneAt = Date.now();
  // One that failed or had no more room was closed, so it opens ahead again.
  if (talk.told.fail || talk.told.is_asleep) wokenAt = 0;
  const unheard = talk.told.unheard || talk.unheard;
  if (unheard) return askRick(unheard, isSpoken);
  // Closed meanwhile, he tells it as a notice.
  if (S.exp !== 'rick') flash('rickdone', RICK_TOLD_MS); else { foldLater(); draw(); if (!isSpoken) goOnTyping() }
  if (isSpoken) tellAloud(talk);
}
/* an answer that needs no AI */
function sayAtOnce(text, say, isSpoken = false) {
  dropRickNotice('rickdone');
  beginTalk({ text, stage: 'done', by: '', acts: [], ask: null, isSpoken, doneAt: Date.now(), told: { say, by: '', refused: false, fail: null } });
  threadToEnd();
  isRickTyped = false; S.exp = 'rick'; foldLater(); draw();
  if (isSpoken) tellAloud(rickTalk);
}
const OPENS_SOMETHING = ['program.open', 'site.open'];
const HEARD_FROM_RICK = {
  thinking({ details }) { rickTalk.by = details },
  ask({ ticket, details: { always, items, is_deleting, is_running, is_pressing, has_read_outside, starts_in } }) { rickTalk.ask = { ticket, items, always: always ?? [], isDeleting: is_deleting, isRunning: !!is_running, isPressing: !!is_pressing, hasReadOutside: has_read_outside, isComing: !!starts_in, startsAt: 0 }; rickTalk.wasAsked = true; if (starts_in) countOnceTold(rickTalk.ask, starts_in); else if (rickTalk.isSpoken) askAloud(rickTalk.ask) },
  closed({ ticket }) { if (rickTalk.ask?.ticket === ticket) { rickTalk.ask = null; dropRickNotice() } },
  check({ ticket, details }) { invoke('rick_reply', { ticket, value: details.map(checkForRick) }) },
  looked({ details: { connection } }) { rickTalk.lookedAt = [...new Set([...(rickTalk.lookedAt ?? []), connection])] },
  did({ details }) { rickTalk.acts.push(computerAct(details)); if (OPENS_SOMETHING.includes(details.name) && !details.is_another_way && details.facts.name) (rickTalk.opened ??= []).push(details.facts.name) },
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
function dropRickNotice(kind = 'rickask') {
  waiting = waiting.filter(({ k }) => k !== kind);
  if (S.note?.k === kind) next();
}
/* `answer`: true, false or 'always', which Rust keeps for the next time */
function answerRick(answer) {
  const { ticket } = rickTalk.ask;
  rickTalk.ask = null; dropRickNotice(); rickTalk.stage = 'thinking'; rickTalk.wasAsked = true;
  invoke('rick_reply', { ticket, value: answer });
}

/* without limits, the computer still waits some seconds before it turns off */
const secondsLeft = ({ startsAt }) => Math.max(0, Math.ceil((startsAt - Date.now()) / 1000));
/* The seconds begin only when the user knows of it: after he said it, or with it on the screen. When neither is possible it
   becomes a question, and waits. */
async function countOnceTold(ask, seconds) {
  const knows = await tellWhatComes(ask);
  if (rickTalk?.ask !== ask) return;
  if (knows) { ask.startsAt = Date.now() + seconds * 1000; countDownRick(ask.ticket) } else ask.isComing = false;
  draw();
}
/* a "cancel" still being said or written down is waited for */
const mayBeCancelling = () => ['hearing', 'writing'].includes(rickEars?.stage);
function countDownRick(ticket) {
  setTimeout(() => {
    const ask = rickTalk?.ask;
    if (ask?.ticket !== ticket) return;
    if (secondsLeft(ask) || mayBeCancelling()) { draw(); countDownRick(ticket) } else { answerRick(true); draw() }
  }, 1000);
}

/* what he does without any AI */
const answersAlone = text => usesHunch() || !!openingAsked(text) || !!nameTaught(text) || (cfg.rick.sees && !!pointedAt(text));
let wokenAt = 0;
/* starting the AI is part of the wait, so the one that will answer opens while the user still types or speaks */
function wakeRick() {
  if (!rickReady() || Date.now() - wokenAt < WAKES_AGAIN_MS || rickBusy()) return;
  wokenAt = Date.now();
  invoke('rick_wake', { choices: mindsInUse(), mayLeave: cfg.rick.leaves, connections: connectionsToTell() });
}
/* under what is typed, for what is neither a sum nor an order */
function rickOffer(text) {
  if (!cfg.rick.on || text.trim().length < 3) return '';
  if (!rickReady() && !answersAlone(text)) return `<div class="row command"><span class="g"><b>${tr('rick.ask')}</b></span><button class="p a fix" data-do="ricksettings">${tr('rick.choose_ai')}</button></div>`;
  wakeRick(); wakeHunch();
  return `<div class="row command"><span class="g"><b>${tr('rick.ask')}</b></span><button class="p a fix" data-do="askrick">${tr('rick.send')}</button></div>`;
}
/* returns whether he took what is typed in the line */
function giveToRick() {
  const text = question;
  if (!(rickReady() || answersAlone(text)) || !text.trim()) return false;
  question = '';
  const field = view?.querySelector('[data-text="question"]');
  if (field) { field.value = ''; field.blur() }
  askHereFirst(text);
  return true;
}
Object.assign(A, {
  askrick() { giveToRick() },
  // The same lock of the agents' permissions: a double click, or an unread list, answers nothing.
  rickanswer(choice) { const [ticket, verdict] = choice.split(','); if (rickTalk?.ask?.ticket === +ticket && takesAnswer(rickAskId(+ticket), verdict)) answerRick(verdict === 'always' ? 'always' : verdict === 'allow') },
  /* what was already done is not to be done twice, so then it is not offered */
  rickagain() { if (canAskAgain(rickTalk)) askRick(rickTalk.text, rickTalk.isSpoken) },
  rickstop() { if (rickTalk) rickTalk.isStopped = true; invoke('rick_stop') },
  async rickundo(at) {
    const act = rickTalk.acts[at], undo = act.undo;
    act.undo = null;
    // Only what is done in Rust says that it did not work, such as a file that changed since.
    if (await undo() === false) act.isStuck = true; else act.isUndone = true;
    foldLater(); draw();
  }
});
