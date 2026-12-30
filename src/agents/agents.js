/* Coding agents live: which are followed, when they end, and the permission requests of Claude Code and Codex answered from the island. */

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
/* who else wants to know that one finished: a part adds itself here */
const AGENT_ENDED = [];
const finishedNotice = session => { AGENT_ENDED.forEach(tell => tell(session)); flash('agentdone', 8000, { agent: session.agent, session: session.id, project: session.project }) };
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
/* the hook of Codex may still be there after the user stopped following it */
const isHeard = agent => agentsOn() && (agent !== 'codex' || cfg.agents.includes(agent));
listen('agent', event => {
  if (!isHeard(event.agent)) { if (event.ask) answerAgent(event.ask, 'terminal'); return }
  const act = AGENT_EVENTS[event.event];
  if (!act) return;
  forgetOldSessions();
  const session = Object.assign(sessionOf(event.session, event.agent), { seenAt: Date.now() });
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

/* ---------- notices ---------- */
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
