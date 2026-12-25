/* The part of the settings where the user connects other systems and chooses what Rick may do in each one. */

/* the connection and the use that are open, and what is typed to find a use */
let openConnection = '', openUse = '', useWords = '', isShowingTrust = false;
/* { use, change } waiting for the user to read what it means */
let riskyChange = null;
/* what the last call of a use took: { use, took } or { use, wrong } */
let useTried = null;

const stateOf = ({ id, isOn }) => { const { isGoing, fail } = connectionLooks[id] ?? {}; return !isOn ? ['none', 'connect.off'] : isGoing ? ['none', 'connect.looking'] : fail ? ['bad', 'connect.short_' + fail] : ['', 'connect.on'] };
function stateText(connection) { const [look, text] = stateOf(connection); return `<span class="state ${look}">${tr(text)}</span> · ${tr('connect.uses_in_use', { n: usesInUse(connection).length, all: connection.uses.length })}` }
const connectionRow = connection => {
  const { id, name, isOn } = connection, waiting = toReview(connection).length;
  return `<div class="row"><button class="g wrap open-connection" data-do="connection:${esc(id)}">${esc(name)}<small>${stateText(connection)}</small></button>${waiting ? `<span class="review">${tr('connect.to_review', { n: waiting })}</span>` : ''}${bt('connection:' + esc(id), 'more', tr('connect.open', { name: esc(name) }), 'n sm')}${switchFor('connectpower:' + esc(id), isOn, esc(name))}</div>`;
};
function connectionsList() {
  const all = connections.all();
  if (!all.length) return partTitle(tr('rick.part_connect'), tr('connect.hint')) + `<div class="card no-connections"><b>${tr('connect.first')}</b><p>${tr('connect.first_text')}</p><ul><li>${tr('connect.example_look')}</li><li>${tr('connect.example_do')}</li></ul>${fixButton(fix('connectnew', tr('connect.add')), 'a')}</div>`;
  return partTitle(tr('rick.part_connect'), tr('connect.hint')) + inCard(all.map(connectionRow).join('')) + `<div class="form-ends">${fixButton(fix('connectnew', tr('connect.add')), 'a')}</div>`;
}

/* ---------- one connection ---------- */
const asksAs = ({ does }) => tr(does === 'delete' ? 'connect.confirms' : 'connect.asks');
const useState = use => use.news === 'changed' ? tr('connect.paused') : !use.isOn ? tr('connect.off') : use.isDirect ? tr('connect.direct') : asksAs(use);
const useEntry = use => `<div class="use${use.isOn ? '' : ' is-off'}"><button class="use-tick" role="checkbox" aria-checked="${!!use.isOn && use.news !== 'changed'}" data-do="useswitch:${esc(use.id)}" aria-label="${esc(useName(use))}">${I('ok')}</button><button class="g use-name" data-do="usemore:${esc(use.id)}" aria-expanded="${openUse === use.id}">${esc(useName(use))}${use.news ? `<span class="news">${tr('connect.news_' + use.news)}</span>` : ''}</button><small>${useState(use)}</small></div>${openUse === use.id ? useDetails(use) : ''}`;
const useLine = (label, control) => `<div class="use-line"><span>${tr(label)}</span>${control}</div>`;
const RISKS = { direct: 'connect.risk_direct', gone: 'connect.risk_gone', does: 'connect.risk_does' };
const triedText = ({ took, wrong }) => wrong == null ? tr('connect.tried', { n: took }) : wrong;
function useDetails(use) {
  const { id, does, isDirect, parts, tool, about, needs, news } = use;
  return `<div class="use-details">${about ? `<p>${esc(about)}</p>` : ''}<p>${needs.length ? tr('connect.needs', { what: esc(needs.join(', ')) }) : tr('connect.needs_none')} <code>${esc(tool)}</code></p>${parts.length ? `<p>${tr('connect.split')}</p>` : ''}
    ${news === 'changed' ? useLine('connect.news_changed', `<span class="g wrap">${tr('connect.changed_hint')}</span>${fixButton(fix('useseen:' + esc(id), tr('connect.it_is_right')), 'a')}`) : ''}
    ${useLine('connect.does', choiceOf('usedoes', ['see', 'change', 'delete'].map(kind => [`${esc(id)}|${kind}`, tr('connect.does_' + kind)]), `${esc(id)}|${does}`))}
    ${useLine('connect.rick', choiceOf('usedirect', [[`${esc(id)}|yes`, tr('connect.direct')], [`${esc(id)}|no`, asksAs(use)]], `${esc(id)}|${isDirect ? 'yes' : 'no'}`))}
    ${riskyChange?.use === id ? `<div class="risk" role="alert"><p>${tr(RISKS[riskyChange.why])}</p><div class="form-ends">${fixButton(fix('riskno', tr('check.cancel')))}${fixButton(fix('riskyes', tr('connect.risk_yes')), 'a')}</div></div>` : ''}
    ${does === 'see' && use.told === 'see' && !needs.length ? useLine('connect.try', useTried?.use === id ? `<span class="g wrap">${useTried.isGoing ? tr('connect.trying') : esc(triedText(useTried))}</span>` : fixButton(fix('usetry:' + esc(id), tr('connect.try_now')))) : ''}</div>`;
}
const isWanted = use => { const wanted = plainWord(useWords).split(/\s+/).filter(Boolean), text = plainWord([useName(use), use.id, use.about].join(' ')); return wanted.every(word => text.includes(word)) };
function useGroups(connection) {
  const found = connection.uses.filter(isWanted), waiting = found.filter(({ news }) => news);
  const group = (name, uses, control = '') => uses.length ? `<div class="group-name use-group"><span class="g">${name}</span>${control}</div><div class="card uses">${uses.map(useEntry).join('')}</div>` : '';
  const groups = group(tr('connect.group_review'), waiting) + USE_KINDS.map(kind => { const uses = found.filter(({ does, news }) => does === kind && !news); return group(tr('connect.group_' + kind), uses, `<button class="text-link" data-do="useall:${kind}">${tr(uses.every(({ isOn }) => isOn) ? 'connect.all_off' : 'connect.all_on')}</button>`) }).join('');
  return groups || `<div class="hint">${tr(connection.uses.length ? 'connect.none_found' : 'connect.no_uses')}</div>`;
}
const trustRow = ({ isOnlyHere, isTrusted }) => `<button class="row" data-do="connecttrust" aria-expanded="${isShowingTrust}"><span class="g">${tr('connect.trust')}<small class="wrap">${tr(isOnlyHere ? 'connect.only_here_short' : 'connect.any_ai_short')} · ${tr(isTrusted ? 'connect.trusted_short' : 'connect.careful_short')}</small></span>${I('more')}</button>`
  + (isShowingTrust ? rowSaying(tr('rick.rules_only_here'), tr('connect.only_here_hint'), switchFor('connectset:isOnlyHere', isOnlyHere, tr('rick.rules_only_here'))) + rowSaying(tr('connect.trusted'), tr('connect.trusted_hint'), switchFor('connectset:isTrusted', isTrusted, tr('connect.trusted'))) : '');
const troubleOf = ({ id, isOn }) => { const { fail, words } = connectionLooks[id] ?? {}; return isOn && fail ? `<div class="risk"><b>${tr('connect.short_' + fail)}</b><p>${esc(whyNotConnected({ fail, words }))} ${tr('connect.trouble_hint')}</p><div class="form-ends">${fixButton(fix('connectchange:' + esc(id), tr('connect.change')))}${fixButton(fix('connectlook:' + esc(id), tr('common.retry')), 'a')}</div></div>` : '' };
function connectionPage(connection) {
  const { id, name, isOn, notes } = connection;
  return `<div class="part-head">${bt('connectionback', 'back', tr('rick.back'), 'n sm')}<div class="part-title"><b>${esc(name)}</b><small>${stateText(connection)}</small></div>${bt('connectlook:' + esc(id), 'redo', tr('connect.look_again'), 'n sm')}${switchFor('connectpower:' + esc(id), isOn, esc(name))}</div>`
    + troubleOf(connection) + `<input class="field find-use" data-text="finduse" value="${esc(useWords)}" placeholder="${tr('connect.find')}" autocomplete="off" aria-label="${tr('connect.find')}">` + `<div class="use-groups">${useGroups(connection)}</div>`
    + `<div class="group-name">${tr('connect.notes')}</div><textarea class="field rules-text notes" data-text="connectnotes" maxlength="${LONGEST_INSTRUCTIONS}" placeholder="${tr('connect.notes_hint')}" aria-label="${tr('connect.notes')}">${esc(notes)}</textarea>`
    + inCard(trustRow(connection) + `<button class="row" data-do="connectchange:${esc(id)}"><span class="g">${tr('connect.change')}</span>${I('more')}</button>`)
    + inCard(isDeleting('connection') ? deleteRow('connectforget', tr('connect.forget_ask', { name: esc(name) }), tr('connect.forget_hint')) : `<button class="row" data-do="confirm:delete-connection">${I('trash')}<span class="g">${tr('connect.forget')}</span></button>`);
}
const closeUses = () => { openUse = useWords = ''; riskyChange = useTried = null; isShowingTrust = false };
RICK_PARTS.rickconnect = {
  isMissing: () => connections.all().some(isConnectionWaiting),
  // What was typed is still there for who closed the island to copy the rest.
  opens() { openConnection = ''; if (!isDraftBegun()) draft = null; closeUses(); lookAtConnections() },
  draw: () => { const open = connectionNamed(openConnection); return draft ? connectionForm() : open ? connectionPage(open) : connectionsList() }
};
HOLDS_OPEN.push(() => S.tab === 'set' && S.sub === 'rickconnect' && !!draft);

document.addEventListener('input', ({ target }) => {
  const field = target.dataset?.text, open = connectionNamed(openConnection);
  if (!open || !['finduse', 'connectnotes'].includes(field)) return;
  if (field === 'connectnotes') connections.put({ ...open, notes: target.value });
  else { useWords = target.value; view.querySelector('.use-groups').innerHTML = useGroups(open) }
  html = V[key()]();
});

/* ---------- what is chosen ---------- */
const changeConnection = change => connections.put({ ...connectionNamed(openConnection), ...change });
const changeUse = (id, change) => changeConnection({ uses: connectionNamed(openConnection).uses.map(use => use.id === id ? { ...use, ...change } : use) });
const useNamed = id => connectionNamed(openConnection).uses.find(use => use.id === id);
/* a change that lets him do more is explained first, and done only after a yes */
function askRisk(use, why, change) { riskyChange = { use, why, change } }
Object.assign(A, {
  connection(id) { openConnection = id; closeUses() },
  connectionback() { openConnection = ''; closeUses() },
  connectpower(id) { const connection = connectionNamed(id); connections.put({ ...connection, isOn: !connection.isOn }); if (!connection.isOn) lookAtConnection(id) },
  connectlook(id) { lookAtConnection(id) },
  connecttrust() { isShowingTrust = !isShowingTrust },
  connectset(what) { changeConnection({ [what]: !connectionNamed(openConnection)[what] }) },
  connectforget() { const id = openConnection; S.confirming = ''; connections.remove(id); delete connectionLooks[id]; invoke('rick_connection_key', { id, access: null }); openConnection = '' },
  useswitch(id) {
    const use = useNamed(id);
    // One that changed is read before it is turned on again.
    if (use.news === 'changed') { openUse = id; return }
    changeUse(id, { isOn: !use.isOn, news: '' });
    if (!use.isOn && use.does === 'unknown') openUse = id;
  },
  usemore(id) { openUse = openUse === id ? '' : id; riskyChange = useTried = null },
  useseen(id) { changeUse(id, { news: '', isOn: true }) },
  useall(kind) {
    const isPart = use => use.does === kind && !use.news && isWanted(use), { uses } = connectionNamed(openConnection), isOn = !uses.filter(isPart).every(use => use.isOn);
    changeConnection({ uses: uses.map(use => isPart(use) ? { ...use, isOn } : use) });
  },
  usedoes(choice) {
    const [id, does] = choice.split('|'), use = useNamed(id), change = { does, isDirect: does === 'see' };
    if (does === use.does) return;
    // Said to delete by the system or by its name, taking it out of there takes the care away too.
    if (use.does === 'delete' || (does === 'see' && use.told !== 'see')) return askRisk(id, 'does', change);
    riskyChange = null; changeUse(id, change);
  },
  usedirect(choice) {
    const [id, answer] = choice.split('|'), use = useNamed(id), isDirect = answer === 'yes';
    if (isDirect && use.does !== 'see' && !use.isDirect) return askRisk(id, use.does === 'delete' ? 'gone' : 'direct', { isDirect });
    riskyChange = null; changeUse(id, { isDirect });
  },
  riskno() { riskyChange = null },
  riskyes() { const { use, change } = riskyChange; riskyChange = null; changeUse(use, change) },
  async usetry(id) {
    useTried = { use: id, isGoing: true };
    const told = await invoke('rick_connection_try', { connection: forRust(connectionNamed(openConnection)), named: id }) ?? { fail: 'offline' };
    if (useTried?.use === id) useTried = told.fail ? { use: id, wrong: whyNotConnected(told) } : { use: id, took: told.took };
    draw();
  }
});
