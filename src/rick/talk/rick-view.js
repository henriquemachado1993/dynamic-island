/* The conversation with Rick: what was asked, what he wants to do or did, and his answer. Short, for a two second look. */

/* the tickets of Rick and the requests of the agents share one guard, so their numbers must not meet */
const rickAskId = ticket => 1e9 + ticket;

const rickLine = (icon, what, detail) => `<div class="rick-item">${icon}<div class="g"><b>${esc(what)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</div></div>`;
function rickAskItem(asked) {
  const { icon, what, detail, rows } = lookOf(asked);
  // Each file is a line of its own: nothing is done to what was not shown.
  return rickLine(I(icon), what, detail) + rows.map(([name, about, sign]) => rickLine(I(sign), name, about)).join('');
}
const askedFor = items => items.reduce((sum, { facts }) => sum + (facts?.items?.length ?? 1), 0);
function rickAskCard({ ticket, items, isDeleting, hasReadOutside, startsAt }) {
  const button = (verdict, name, look) => `<button class="${look}" data-do="rickanswer:${ticket},${verdict}"${verdict === 'allow' ? ' disabled' : ''}>${name}</button>`;
  return `<div data-asking="${rickAskId(ticket)}"><div class="r"><span class="hand">${I('hand')}</span><div class="g"><b>${startsAt ? tr('rick.starts_in', { n: secondsLeft({ startsAt }) }) : tr(isDeleting ? 'rick.may_delete' : 'rick.may_do')}</b><small>${tr(isDeleting ? 'rick.delete_hint' : 'rick.do_hint')}</small></div></div>
    <div class="ask-whole"><div class="cmd ask-text">${items.map(rickAskItem).join('')}</div><button class="ask-more" data-do="askmore:${rickAskId(ticket)}" hidden></button></div>${hasReadOutside ? `<div class="hint warned">${tr('rick.suspect')}</div>` : ''}
    <div class="r answers">${button('allow', isDeleting ? tr('rick.delete_items', { n: askedFor(items) }) : tr('rick.do'), 'p a')}${button('deny', tr('check.cancel'), 'p')}</div></div>`;
}
const rickAct = ({ icon, what, detail, undo, isUndone, isStuck }, at) => `<div class="row rick-act${isUndone ? ' undone' : ''}" data-step="act${at}">${I(icon)}<span class="g"><b>${esc(what)}</b><small>${esc(isUndone ? tr('rick.undone') : isStuck ? tr('rick.stuck') : detail)}</small></span>${undo ? `<button class="p fix" data-do="rickundo:${at}">${tr('common.undo')}</button>` : isUndone ? '' : `<span class="did">${I('ok')}</span>`}</div>`;
const rickWords = ({ say, refused, fail }) => refused ? tr('rick.refused') : fail ? tr('rick.fail_' + fail) : say || tr('rick.done');
const rickSays = told => esc(rickWords(told));
const rickField = () => `<div class="rick-line">${rickReady() ? rickInput() : `<button class="p" data-do="ricksettings">${tr('rick.choose_ai')}</button>`}${earsButton()}</div>${earsLine()}`;
const rickInput = () => `<input class="field" data-text="rick" placeholder="${tr('rick.placeholder')}" autocomplete="off" aria-label="${tr('rick.placeholder')}">`;
const freeMark = () => isFree() ? `<span class="mood is-asking">${tr('rick.mode_free')}</span>` : '';

V['x-rick'] = () => {
  if (!rickTalk) return `<div class="x rick" style="--w:460px"><div class="r">${orb(isHearing())}<div class="g"><b>Rick</b></div>${freeMark()}${hub()}</div>${rickField()}</div>`;
  const { text, stage, by, acts, ask, told } = rickTalk;
  if (ask) return `<div class="x rick" style="--w:520px">${rickAskCard(ask)}${earsLine()}</div>`;
  const head = `<div class="r">${orb(stage === 'thinking' || isHearing())}<div class="g asked">${esc(text)}</div>${freeMark()}${stage === 'thinking' ? bt('rickstop', 'x', tr('rick.stop'), 'n') : hub()}</div>`;
  const done = acts.length ? `<div class="pane list">${acts.map(rickAct).join('')}</div>` : '';
  if (stage === 'thinking') return `<div class="x rick" style="--w:460px">${head}${done}<small role="status">${tr('rick.thinking', { ai: mindName(by) })}</small>${earsLine()}</div>`;
  return `<div class="x rick" style="--w:460px">${head}<div class="said${told.fail ? ' warned' : ''}" role="status">${rickSays(told)}</div>${told.fail === 'signed_out' && SIGNS_IN_WITH[told.by] ? `<button class="p a" data-do="signin:${SIGNS_IN_WITH[told.by]}">${tr('check.sign_in')}</button>` : ''}${done}${rickField()}${told.fail || !told.by ? '' : `<small>${tr('rick.by', { ai: mindName(told.by) })}</small>`}</div>`;
};
N.rickdone = () => [I(rickTalk.told.fail ? 'alert' : 'ok'), 'Rick', rickSays(rickTalk.told), `<button class="p fix" data-do="seerick">${tr('common.view')}</button>`, 440];
N.rickask = () => [I('hand'), tr('rick.waits'), rickTalk.ask ? tr(rickTalk.ask.isDeleting ? 'rick.may_delete' : 'rick.may_do') : '', `<button class="p a fix" data-do="seerick">${tr('common.view')}</button>`, 400];
A.seerick = () => { S.exp = 'rick'; next() };
A.ricksettings = () => { S.exp = 'hub'; A.tab('set'); S.sub = 'rick'; TAB_SHOWN.set?.(true) };
