/* Coding agents live: which are followed, when they end, and Claude Code's permission requests answered from the island. */

Object.assign(P, {
  agent: '<path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600 5.600 18.400"/>',
  hand: '<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5M11 11V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6a1.500 1.500 0 0 1 3 0v8a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4.500l-1.200-2.700a1.500 1.500 0 0 1 2.700-1.300L8 14"/>'
});
const SILENT_AGENT_MS = 600000;
/* followed by reading their files; Claude Code is followed while its hooks are connected */
const FILE_AGENTS = ['codex', 'copilot'];
const followedAgents = () => agentsOn() ? [...(S.hooksOn ? ['claude'] : []), ...cfg.agents] : [];
const followAgents = () => {
  for (const session of agentSessions.values()) if (!followedAgents().includes(session.agent)) agentSessions.delete(session.id);
  invoke('follow_agents', { agents: followedAgents() });
};

/* Not in use, Claude Code's hooks stay where they are and its questions go straight to the terminal. */
function switchAgents() {
  if (!agentsOn()) {
    for (const { asks } of agentSessions.values()) asks.forEach(({ ask }) => answerAgent(ask, 'terminal'));
    usage = null;
  }
  followAgents(); askUsage();
}

/* ---------- following ---------- */
const finishedNotice = session => flash('agentdone', 8000, { agent: session.agent, project: session.project, title: session.title });
listen('agent_log', news => {
  const finished = takeNews(news), session = sessionOf(news.session, news.agent);
  // Claude Code tells its own end through the hook, at once.
  if (finished && news.agent !== 'claude') finishedNotice(session);
  draw();
});
const AGENT_EVENTS = {
  UserPromptSubmit(session) { session.working = true },
  PermissionRequest(session, event) {
    if (!event.ask) return flash('attention', 12000, event);
    if (!allowed('ask')) return answerAgent(event.ask, 'terminal');
    session.asks.push(event);
    flash('ask', 120000, event);
  },
  Stop(session) { session.working = false; finishSteps(session); finishedNotice(session) },
  SessionEnd(session) { agentSessions.delete(session.id) }
};
listen('agent', event => {
  if (!agentsOn()) { if (event.ask) answerAgent(event.ask, 'terminal'); return }
  const act = AGENT_EVENTS[event.event];
  if (!act) return;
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

const busyAgents = () => [...agentSessions.values()].filter(s => s.asks.length || (s.working && Date.now() - s.seenAt < SILENT_AGENT_MS));
const frontAgent = () => busyAgents().sort((a, b) => b.asks.length - a.asks.length || b.seenAt - a.seenAt)[0];
function doingNow(session) {
  const step = session.log.findLast(entry => entry.kind === 'step');
  return step ? stepTitle(step) : tr('agent.thinking');
}

/* ---------- permission request ---------- */
const askButtons = ask => `<div class="r asks"><button class="p" data-do="ask:${ask.ask},terminal">${tr('agent.in_terminal')}</button><button class="p" data-do="ask:${ask.ask},deny">${tr('agent.deny')}</button>${ask.too_long ? '' : `${ask.can_always ? `<button class="p" data-do="ask:${ask.ask},always">${tr('agent.always')}</button>` : ''}<button class="p a" data-do="ask:${ask.ask},allow">${tr('agent.allow')}</button>`}</div>`;
const askCard = ask => `<div class="r"><span class="hand">${I('hand')}</span><div class="g"><b>${tr('agent.allow_tool', { tool: esc(ask.tool.split('__').pop()) })}</b><small>${esc(ask.project)}</small></div></div>
  <pre class="cmd">${esc(ask.detail)}${ask.too_long ? '\n...' : ''}</pre>${ask.too_long ? `<div class="hint">${tr('agent.too_long')}</div>` : ''}${askButtons(ask)}`;
V.ask = () => `<div class="x note" style="--w:${askWidth(S.note.data)}px">${askCard(S.note.data)}</div>`;
N.ask = ask => [I('hand'), tr('agent.asks'), esc(ask.tool), `<button class="p" style="flex:none" data-do="agents">${tr('common.view')}</button>`];
N.attention = event => [I('hand'), tr('agent.waits'), esc(event.project), '', 380];
N.agentdone = done => [brandLogo(done.agent, 'inline'), tr('agent.finished', { agent: BRAND_NAMES[done.agent] }), esc([done.project, done.title].filter(Boolean).join(': ')), `<button class="p" style="flex:none" data-do="agents">${tr('common.view')}</button>`, 440];

/* ---------- activity and tab ---------- */
V['c-agent'] = () => {
  const session = frontAgent(), asking = session.asks.length;
  return C(`<span class="${asking ? 'hand' : 'spin'}">${asking ? I('hand') : brandLogo(session.agent, 'inline')}</span><span class="step">${esc(asking ? tr('agent.asks_short') : doingNow(session))}</span>`);
};
summary.agent = () => { const session = frontAgent(); return [`<span class="${session.asks.length ? 'hand' : 'spin'}">${session.asks.length ? I('hand') : brandLogo(session.agent, 'inline')}</span>`, esc(session.title || session.project), ''] };
const cardOrUsage = () => `${cardHead()}${agentView() === 'usage' ? usageCard() : agentCard()}`;
V['x-agent'] = () => shownAgent() || agentView() === 'usage' ? `<div class="x agents-card" style="--w:${CARD_WIDTH}px">${cardOrUsage()}</div>` : V['x-hub']();
V['x-agentfull'] = () => shownAgent() ? `<div class="x" style="--w:${panelWidth()}px">${agentPanel(bt('agentcard', 'collapse', tr('agent.collapse'), 'n') + hub())}</div>` : V['x-hub']();

const followRow = () => `<div class="row"><span class="g wrap">${tr('agent.follow')}<small class="wrap">${tr('agent.follow_hint')}</small></span>
  <div class="chips follow"><button data-do="hooks:${S.hooksOn ? 'off' : 'on'}" aria-pressed="${!!S.hooksOn}">${brandLogo('claude')}</button>${FILE_AGENTS.map(agent => `<button data-do="follow:${agent}" aria-pressed="${cfg.agents.includes(agent)}">${brandLogo(agent)}</button>`).join('')}</div></div>${S.hooksOn ? '' : connectCard()}`;
const connectCard = () => `<div class="hint">${tr('agent.connect_hint')}</div>
  ${S.hooksError ? `<div class="hint">${tr('agent.connect_failed', { reason: esc(S.hooksError) })}</div>` : ''}<button class="p a flat" data-do="hooks:on">${tr('agent.connect')}</button>`;
const claudeLimitRows = H.claude;
H.claude = cardOrUsage;
Object.assign(A, {
  ask(choice) { const [id, verdict] = choice.split(','); answerAgent(+id, verdict) },
  agentview(view) { S.agentView = view; if (view === 'usage') { askUsage(); readPlanLimits() } },
  agents() { S.exp = 'agent'; S.agentView = null; S.agentId = S.note?.data.session ?? null; if (S.note?.k === 'agentdone') next() },
  usage() { A.tab('claude'); A.agentview('usage') },
  follow(agent) { cfg.agents = cfg.agents.includes(agent) ? cfg.agents.filter(other => other !== agent) : [...cfg.agents, agent]; store('cfg', cfg); followAgents(); readPlanLimits() },
  async hooks(to) {
    S.hooksError = '';
    try { S.hooksOn = await T_.core.invoke('agent_hooks', { set: to === 'on' }) } catch (error) { S.hooksError = String(error) }
    followAgents(); draw();
  }
});
