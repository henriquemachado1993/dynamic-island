/* The conversation with Rick: what was asked, what he wants to do or did, and his answer. Short, for a two second look. */

/* the tickets of Rick and the requests of the agents share one guard, so their numbers must not meet */
const rickAskId = ticket => 1e9 + ticket;

const rickLine = (icon, what, detail) => `<div class="rick-item">${icon}<div class="g"><b>${esc(what)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</div></div>`;
const wholeText = ({ text, name, look = '' }) => (name ? `<div class="rick-piece">${name}</div>` : '') + `<pre class="rick-whole ${look}">${esc(text)}</pre>`;
function rickAskItem(asked) {
  const { icon, what, detail, whole, rows, isTable } = lookOf(asked);
  if (isTable) return rickLine(I(icon), what, detail) + rows.map(([value, name]) => `<div class="rick-fact"><span>${esc(name)}</span><b>${esc(value)}</b></div>`).join('');
  // Each file is a line of its own: nothing is done to what was not shown.
  return rickLine(I(icon), what, detail) + rows.map(([name, about, sign]) => rickLine(I(sign), name, about)).join('') + whole.map(wholeText).join('');
}
/* What is deleted in another system comes by its ids, and stays deleted. The longest list is of what goes: beside it there
   may be the id of where it is. */
const idsIn = facts => { const names = (facts?.rows ?? []).map(({ name }) => name).filter(asksForId); return Math.max(1, ...names.map(name => names.filter(other => other === name).length)) };
const askedFor = items => items.reduce((sum, { facts }) => sum + (facts?.items?.length ?? idsIn(facts)), 0);
const isElsewhere = items => items.some(({ name }) => name === 'connection.use');
/* what is asked, under it, and the button */
/* the button says what it does, and not only yes */
const YES_WORDS = { 'file.move': 'move', 'file.copy': 'copy', 'file.rename': 'rename', 'file.create': 'create', 'folder.create': 'create', 'file.change': 'change', 'file.read': 'read', 'program.close': 'close', 'computer.sleep': 'sleep', 'computer.restart': 'restart', 'computer.shutdown': 'shutdown' };
function yesWords(items, isComing) {
  const [{ name, facts }] = items;
  if (items.length > 1 && !isComing) return tr('rick.yes_all', { n: items.length });
  if (isComing && !TURNS_OFF_WORDS[name]) return tr('rick.do_now');
  return YES_WORDS[name] ? tr('rick.yes_' + YES_WORDS[name], { n: facts?.items?.length ?? 1 }) : tr('rick.do');
}
const TURNS_OFF_WORDS = { 'computer.restart': 'rick.restarts_in', 'computer.shutdown': 'rick.shuts_down_in' };
const countWords = ask => tr(TURNS_OFF_WORDS[ask.items[0].name] ?? 'rick.starts_in', { n: secondsLeft(ask) });
const cannotGoBack = ({ items, isDeleting }) => isDeleting || items.some(({ name }) => TURNS_OFF_WORDS[name]);
const askWords = ({ items, isDeleting, isRunning, isPressing, isComing }) => isPressing ? [tr('sight.may_press'), tr('sight.press_hint'), tr('sight.press_it')] : isRunning ? [tr('rick.may_run'), tr('rick.run_hint'), tr('rick.run_it')] : isDeleting ? [tr('rick.may_delete'), tr(isElsewhere(items) ? 'connect.no_undo' : 'rick.delete_hint'), tr('rick.delete_items', { n: askedFor(items) })] : [tr('rick.may_do'), tr('rick.do_hint'), yesWords(items, isComing)];
function rickAskCard(ask) {
  const { ticket, items, always = [], hasReadOutside, isComing, startsAt } = ask, [title, hint, yes] = askWords(ask);
  const button = (verdict, name, look) => `<button class="${look}" data-do="rickanswer:${ticket},${verdict}"${APPROVALS.includes(verdict) ? ' disabled' : ''}>${name}</button>`;
  return `<div data-asking="${rickAskId(ticket)}"><div class="r"><span class="hand">${I('hand')}</span><div class="g"><b>${startsAt ? countWords(ask) : isComing ? tr('rick.about_to') : title}</b><small>${hint}</small></div></div>
    <div class="ask-whole"><div class="cmd ask-text">${items.map(rickAskItem).join('')}</div><button class="ask-more" data-do="askmore:${rickAskId(ticket)}" hidden></button></div>${hasReadOutside ? `<div class="hint warned">${tr('rick.suspect')}</div>` : ''}
    ${always.length ? `<div class="hint always">${esc(tr('always.offers', { what: always.map(alwaysText).join(' · ') }))}</div>` : ''}<div class="r answers">${button('allow', yes, cannotGoBack(ask) ? 'p a danger' : 'p a')}${always.length ? button('always', tr('agent.always'), 'p') : ''}${button('deny', tr('check.cancel'), 'p')}</div></div>`;
}
const rickAct = ({ icon, what, detail, undo, isUndone, isStuck }, at) => `<div class="row rick-act${isUndone ? ' undone' : ''}" data-step="act${at}">${I(icon)}<span class="g"><b>${esc(what)}</b><small>${esc(isUndone ? tr('rick.undone') : isStuck ? tr('rick.stuck') : detail)}</small></span>${undo ? `<button class="p fix" data-do="rickundo:${at}">${tr('common.undo')}</button>` : isUndone ? '' : `<span class="did">${I('ok')}</span>`}</div>`;
const aiName = id => id ? mindName(id) : tr('rick.the_ai');
const rickWords = ({ say, refused, fail, by }) => refused ? tr('rick.refused') : fail ? tr('rick.fail_' + fail, { ai: aiName(by) }) : say || tr('rick.done');
const rickSays = told => esc(rickWords(told));
/* his ball, what he hears or heard, and what can be done now */
const rickHead = (text, look, tools) => `<div class="rick-line">${ballPlace()}<span class="g ${look}" role="status">${text}</span>${tools}</div>`;
const typeButton = () => bt('ricktype', 'keyboard', tr('rick.type'), 'n sm');
const shutButton = () => bt('rickshut', 'x', tr('rick.close'), 'n sm');
const voiceTools = () => typeButton() + (rickEars ? bt('rickears', 'x', tr('rick.voice_close'), 'n sm') : shutButton());
/* the first time another one takes over, it says why */
const TAKES_OVER = ['limit', 'signed_out', 'missing'];
const takesOver = ({ by, instead_of: { id, fail } }) => tr('rick.takes_over_' + (TAKES_OVER.includes(fail) ? fail : 'offline'), { from: mindName(id), to: mindName(by) });
/* the AI was chosen in the settings: it is named only when another one answered in its place. One that failed did not
   answer, and is named in what went wrong. */
const isAnother = ({ by }) => !!by && by !== mindsInUse()[0]?.id;
const byAnother = told => told.fail ? '' : told.instead_of ? takesOver(told) : isAnother(told) ? tr('rick.by', { ai: mindName(told.by) }) : '';
/* where the answer came from, in one line */
function sourceLine({ told, lookedAt }) {
  const parts = [byAnother(told), lookedAt && tr('connect.looked_at', { name: lookedAt.join(', ') })].filter(Boolean);
  return parts.length ? `<small class="by">${esc(parts.length > 1 ? parts.map(part => part.replace(/\.$/, '')).join(' · ') : parts[0])}</small>` : '';
}

/* ---------- after a failure ---------- */
const TRIES_AGAIN = ['limit', 'signed_out', 'offline', 'slow', 'format', 'endless', 'meddled'], NEEDS_ANOTHER = ['limit', 'missing', 'no_mind', 'offline'];
const canAskAgain = talk => !!talk && !talk.acts.length && TRIES_AGAIN.includes(talk.told?.fail);
function waysOut(talk) {
  const { fail, by } = talk.told, ways = [];
  if (fail === 'signed_out' && SIGNS_IN_WITH[by]) ways.push(['signin:' + SIGNS_IN_WITH[by], 'check.sign_in']);
  if (canAskAgain(talk)) ways.push(['rickagain', 'common.retry']);
  if (NEEDS_ANOTHER.includes(fail)) ways.push(['ricksettings', 'rick.choose_ai']);
  return ways.length ? `<div class="r ways-out">${ways.map(([act, name], at) => `<button class="p fix${at ? '' : ' a'}" data-do="${act}">${tr(name)}</button>`).join('')}</div>` : '';
}

/* ---------- while he thinks ---------- */
P.halt = '<rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor"/>';
/* a question in the middle is time of the user, not his */
const takesLong = ({ askedAt, wasAsked }) => !wasAsked && Date.now() - askedAt >= TAKES_LONG_MS;
const thinkingLine = talk => `<small class="thinks">${takesLong(talk) ? tr('rick.still_thinking', { ai: esc(aiName(talk.by)) }) : tr('rick.thinking')}</small>`;

/* ---------- going on by typing ---------- */
const goOnLine = () => askLine('', speakButton(), tr('rick.go_on'));
/* only for who is still here: whoever went to another window keeps the keyboard there */
function goOnTyping() { if (S.exp === 'rick' && !rickTalk.told.fail && document.hasFocus()) typeIn('question') }
const rickView = (width, inside) => `<div class="x rick" style="--w:${width}px">${inside}</div>`;
/* what was done already says it */
const isToldByActs = ({ say, refused, fail }, acts) => !say && !refused && !fail && acts.length > 0;

const speakButton = () => bt('rickears', 'mic', tr('rick.voice_open'), 'n sm'), stopButton = () => bt('rickstop', 'halt', tr('rick.stop'), 'sm');
const saidAloud = (told, acts) => isToldByActs(told, acts) ? '' : `<div class="said${told.fail ? ' warned' : ''}${acts.length ? ' brief' : ''}" role="status">${rickSays(told)}</div>`;
const isGoneOnByTyping = () => isRickTyped || (!!rickTalk && !rickEars && !rickTalk.told?.fail);

/* the same talk at the end of the whole conversation */
function wholeTalk() {
  const { text, stage, acts = [], told } = rickTalk ?? {}, deeds = acts.map(rickAct).join('');
  if (stage === 'thinking') return threadView(stopButton(), saidByUser(text) + thinkingLine(rickTalk) + deeds, footWith(earsLine(), '', threadButton()), '');
  const last = rickTalk ? saidByUser(text) + saidAloud(told, acts) + waysOut(rickTalk) + moreOf(told) + deeds : '';
  return threadView(isGoneOnByTyping() ? shutButton() : voiceTools(), last, rickTalk ? rickFoot(rickTalk) : footWith(earsLine(), '', threadButton()), isGoneOnByTyping() ? goOnLine() : '');
}
V['x-rick'] = () => {
  const { text, stage, acts, ask, told } = rickTalk ?? {};
  if (ask) return rickView(480, rickHead(esc(text), 'before', '') + rickAskCard(ask) + footWith(earsLine()));
  if (isThreadOpen) return wholeTalk();
  if (isRickTyped) return rickView(400, askLine(ballPlace(), threadIcon() + speakButton() + shutButton()));
  if (!rickTalk) return rickView(360, rickHead(rickEars ? esc(earsText()) : tr('rick.voice_open'), 'waits', freeMark() + threadIcon() + voiceTools()));
  const done = acts.length ? `<div class="pane list">${acts.map(rickAct).join('')}</div>` : '';
  if (stage === 'thinking') return rickView(400, rickHead(esc(text), 'heard', stopButton()) + footWith(thinkingLine(rickTalk)) + done + (rickEars?.hint ? earsLine() : ''));
  const width = hasMore(told) ? 480 : 400, isTyping = isGoneOnByTyping();
  return rickView(width, rickHead(esc(text), 'before', isTyping ? shutButton() : voiceTools()) + saidAloud(told, acts) + waysOut(rickTalk) + moreOf(told) + done + rickFoot(rickTalk) + (isTyping ? goOnLine() : ''));
};
N.rickdone = () => [I(rickTalk.told.fail ? 'alert' : 'ok'), 'Rick', `<span class="two-lines">${rickSays(rickTalk.told)}</span>`, `<button class="p fix" data-do="seerick">${tr('common.view')}</button>`, 440];
N.rickask = () => [I('hand'), tr('rick.waits'), rickTalk.ask ? askWords(rickTalk.ask)[0] : '', `<button class="p a fix" data-do="seerick">${tr('common.view')}</button>`, 400];
A.seerick = () => { isRickTyped = false; S.exp = 'rick'; foldLater(); next() };
A.ricksettings = () => openRickPart('rickai');
