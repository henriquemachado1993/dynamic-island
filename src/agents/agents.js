/* Coding agents live: which are followed, when they end, and Claude Code's permission requests answered from the island. */

Object.assign(P, {
  agent: '<rect x="4.500" y="8" width="15" height="11.500" rx="3.500"/><path d="M12 8V4M9.300 12.700v2M14.700 12.700v2M2 12.500v2.500M22 12.500v2.500"/>',
  hand: '<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5M11 11V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6a1.500 1.500 0 0 1 3 0v8a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4.500l-1.200-2.700a1.500 1.500 0 0 1 2.700-1.300L8 14"/>'
});

/* Not in use, Claude Code's hooks stay where they are and its questions go straight to the terminal. */
function switchAgents() {
  if (!agentsOn()) {
    for (const { asks } of agentSessions.values()) asks.forEach(({ ask }) => answerAgent(ask, 'terminal'));
    usage = null;
  }
  followAgents(); askUsage();
}

/* ---------- following ---------- */
const finishedNotice = session => flash('agentdone', 8000, { agent: session.agent, session: session.id, project: session.project });
listen('agent_log', news => {
  forgetOldSessions();
  const finished = takeNews(news), session = sessionOf(news.session, news.agent);
  // Claude Code tells its own end through the hook, at once.
  if (finished && news.agent !== 'claude') finishedNotice(session);
  draw();
});
const AGENT_EVENTS = {
  UserPromptSubmit(session) { session.working = true; session.since = Date.now() },
  PermissionRequest(session, event) {
    if (!event.ask) return flash('attention', 12000, event);
    if (!allowed('ask')) return answerAgent(event.ask, 'terminal');
    session.asks.push(event);
    // Opened next, it has to show the question and not the page left there before.
    if (!S.exp) S.agentPage = null;
    flash('ask', 120000, event);
  },
  Stop(session) { session.working = false; session.since = Date.now(); finishSteps(session); finishedNotice(session) },
  SessionEnd(session) { endSession(session) }
};
listen('agent', event => {
  if (!agentsOn()) { if (event.ask) answerAgent(event.ask, 'terminal'); return }
  const act = AGENT_EVENTS[event.event];
  if (!act) return;
  forgetOldSessions();
  const session = Object.assign(sessionOf(event.session, 'claude'), { seenAt: Date.now() });
  session.project ||= event.project;
  act(session, event); draw();
});
listen('agent_answered', id => {
  for (const session of agentSessions.values()) session.asks = session.asks.filter(ask => ask.ask !== id);
  waiting = waiting.filter(notice => notice.data.ask !== id);
  if (S.note?.data.ask === id) next();
  draw();
});
const answerAgent = (id, verdict) => invoke('agent_answer', { id, verdict });

const busyAgents = () => [...agentSessions.values()].filter(s => s.asks.length || isWorking(s));
const frontAgent = () => busyAgents().sort((a, b) => b.asks.length - a.asks.length || b.seenAt - a.seenAt)[0];
function doingNow(session) {
  const step = session.log.findLast(entry => entry.kind === 'step');
  return step ? stepTitle(step, step.state === 'run' ? 'doing' : 'did') : tr('agent.thinking');
}

/* ---------- permission request ---------- */
const askTitle = ask => { const kind = stepKind(ask), agent = BRAND_NAMES.claude; return kind === 'other' ? tr('ask.other', { agent, tool: esc(ask.tool.split('__').pop()) }) : tr('ask.' + kind, { agent }) };
/* the two usual answers first and always in the same order; the others are smaller, away from them */
const answerButton = (ask, verdict, name, look = 'p') => `<button class="${look}" data-do="ask:${ask.ask},${verdict}"${verdict === 'always' ? ` title="${tr('agent.always_hint')}"` : ''}>${tr(name)}</button>`;
const canAlways = ({ always = [], too_long }) => always.length > 0 && !too_long;
const alwaysHint = ask => canAlways(ask) ? `<div class="hint always">${tr('agent.always_saves', { rules: esc(ask.always.join(', ')) })}</div>` : '';
const askButtons = ask => `<div class="r answers">${ask.too_long ? '' : answerButton(ask, 'allow', 'agent.allow', 'p a')}${answerButton(ask, 'deny', 'agent.deny')}<span class="g"></span>${canAlways(ask) ? answerButton(ask, 'always', 'agent.always', 'quiet-act') : ''}${answerButton(ask, 'terminal', 'agent.in_terminal', 'quiet-act')}</div>`;
/* what a command asks for besides itself; one without a text of its own shows as it came */
const EXTRA_TEXTS = { dangerouslyDisableSandbox: 'ask.no_sandbox', run_in_background: 'ask.background' };
const askExtras = ({ extras = [] }) => extras.map(([name, value]) => `<div class="hint warned">${EXTRA_TEXTS[name] && value === 'true' ? tr(EXTRA_TEXTS[name]) : esc(`${name}: ${value}`)}</div>`).join('');
const askCard = ask => `<div class="r"><span class="hand">${I('hand')}</span><div class="g"><b>${askTitle(ask)}</b><small>${tr('ask.folder', { folder: esc(ask.project) })}</small></div></div>
  <pre class="cmd">${esc(ask.detail)}${ask.too_long ? '\n...' : ''}</pre>${ask.too_long ? `<div class="hint">${tr('agent.too_long')}</div>` : ''}${askExtras(ask)}${askButtons(ask)}${alwaysHint(ask)}`;
V.ask = () => `<div class="x note" style="--w:${askWidth(S.note.data)}px">${askCard(S.note.data)}</div>`;
N.ask = ask => [I('hand'), tr('agent.asks'), esc(ask.tool), `<button class="p" style="flex:none" data-do="agents">${tr('common.view')}</button>`];
N.attention = event => [I('hand'), tr('agent.waits'), esc(event.project), '', 380];
/* read while drawing: the answer may arrive after the news that it ended */
N.agentdone = ({ agent, session: id, project }) => {
  const session = agentSessions.get(id), finished = tr('agent.finished', { agent: BRAND_NAMES[agent] }), answer = session ? answerOf(session) : '';
  return [brandLogo(agent, 'inline'), answer ? `${finished}: ${esc(agentName(session))}` : finished, answer ? `<span class="two-lines">${esc(answer)}</span>` : esc(session ? agentName(session) : project), `<button class="p" style="flex:none" data-do="agents">${tr('common.view')}</button>`, 480];
};

/* ---------- activity and tab ---------- */
V['c-agent'] = () => {
  const session = frontAgent(), asking = session.asks.length;
  if (asking) return C(`<span class="hand">${I('hand')}</span><span class="step">${tr('agent.asks_short')}</span>`);
  return C(`${brandLogo(session.agent, 'inline')}<span class="words"><span class="step${shineOf(session.agent)}">${esc(doingNow(session))}</span></span>${agentSign(session.agent)}`);
};
summary.agent = () => { const session = frontAgent(); return [session.asks.length ? `<span class="hand">${I('hand')}</span>` : `<span class="duo">${brandLogo(session.agent, 'inline')}${agentSign(session.agent)}</span>`, esc(agentName(session)), ''] };
Object.assign(A, {
  ask(choice) { const [id, verdict] = choice.split(','); answerAgent(+id, verdict) }
});
