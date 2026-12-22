/* The agents at a glance: what is being done, and the answer it needs. The whole conversation is one click away. */

const CARD_STEPS = 5;
Object.assign(P, {
  checks: '<path d="M4 7l1.500 1.500L8 6M4 13l1.500 1.500L8 12M4 19l1.500 1.500L8 18M11.500 7.500H20M11.500 13.500H20M11.500 19.500H20"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', collapse: '<path d="M20 10h-6V4M4 14h6v6M14 10l6-6M10 14l-6 6"/>'
});
const CARD_VIEWS = { progress: ['checks', 'agent.progress'], usage: ['gauge', 'agent.limits'] };
const agentView = () => S.agentView ?? 'progress';
const viewButton = view => { const [symbol, name] = CARD_VIEWS[view]; return `<button class="b view-pick" data-do="agentview:${view}" aria-pressed="${agentView() === view}" aria-label="${tr(name)}" title="${tr(name)}">${I(symbol)}${view === 'progress' && agentView() !== view && [...agentSessions.values()].some(session => session.asks.length) ? '<i class="alert-dot"></i>' : ''}</button>` };
const cardHead = () => {
  const [symbol, name] = CARD_VIEWS[agentView()];
  return `<div class="card-head">${I(symbol)}<span class="g">${tr(name)}</span>${viewButton('progress')}${viewButton('usage')}${agentView() === 'progress' && shownAgent() ? bt('agentfull', 'expand', tr('agent.expand'), 'view-pick') : ''}${S.exp === 'agent' ? hub() : ''}</div>`;
};

function cardStep(step, asking) {
  const waits = asking && step.state === 'run', symbol = waits ? 'hand' : { ok: 'ok', fail: 'x', run: 'play' }[step.state];
  return `<div class="stepline ${step.state}">${I(symbol)}<span>${esc(stepTitle(step))}</span></div>`;
}
function cardSummary(session) {
  const files = changedFiles(session), done = session.plan.filter(item => item.status === 'completed').length, current = session.plan.find(item => item.status === 'in_progress');
  const plan = session.plan.length ? `<div class="glance"><div class="r"><b class="g">${tr('agent.plan')}</b><small>${tr('settings.some_notices', { n: done, total: session.plan.length })}</small></div><div class="track"><i style="width:${done / session.plan.length * 100}%"></i></div>${current ? `<small>${esc(current.content)}</small>` : ''}</div>` : '';
  const total = files.reduce((sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }), { added: 0, removed: 0 });
  return plan + (files.length ? `<button class="glance r" data-do="agentfull"><b class="g">${tr('agent.files', { n: files.length })}</b>${changeCount(total)}</button>` : '') + pullGlance(session);
}
function agentCard() {
  const session = shownAgent();
  if (!session) return `<div class="zone">${tr(followedAgents().length ? 'agent.connected' : 'agent.invitation')}</div>${followedAgents().length ? '' : followRow()}`;
  const steps = session.log.filter(entry => entry.kind === 'step').slice(-CARD_STEPS), ask = session.asks[0];
  const side = ask ? `<div class="asking">${askCard(ask)}</div>` : cardSummary(session);
  return `${sessionTabs(session)}<div class="card-title"><span class="${session.working ? 'spin' : ''}">${brandLogo(session.agent)}</span><b>${BRAND_NAMES[session.agent]}</b><i class="alert-dot still"></i><span>${esc(session.title || session.project)}</span></div>${branchLine(session)}
    <div class="card-body${side ? ' two' : ''}"><div class="card-steps">${steps.map((step, i) => cardStep(step, ask && i === steps.length - 1)).join('') || `<div class="stepline">${tr(session.working ? 'agent.thinking' : 'agent.nothing_yet')}</div>`}</div>${side ? `<div class="card-side">${side}</div>` : ''}</div>`;
}
Object.assign(A, { agentfull() { S.exp = 'agentfull' }, agentcard() { S.exp = 'agent' } });
