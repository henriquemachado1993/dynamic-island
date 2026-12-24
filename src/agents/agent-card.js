/* The agents at a glance: the conversation in front, as it is now, and the others in a list. The whole conversation is
   one click away. */

const STEPS_BEFORE = 2;
Object.assign(P, {
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', collapse: '<path d="M20 10h-6V4M4 14h6v6M14 10l6-6M10 14l-6 6"/>'
});

const whereLine = session => `<span class="where"><span>${esc([BRAND_NAMES[session.agent], session.project].filter(Boolean).join(' · '))}</span>${branchLine(session)}</span>`;
const agentHead = (session, corner) => `<div class="r agent-head">${brandLogo(session.agent)}<div class="g"><b>${esc(agentName(session))}</b>${whereLine(session)}</div>${moodBadge(session)}${corner}</div>`;

/* ---------- what it did and does ---------- */
const STEP_MARKS = { ok: 'ok', fail: 'x' };
const stepLine = step => `<div class="stepline ${step.state}" data-step="${esc(step.call)}">${step.state === 'run' ? busyDot() : I(STEP_MARKS[step.state])}<span>${esc(stepTitle(step, step.state === 'run' ? 'doing' : 'did'))}</span></div>`;
function stepLines(session) {
  const steps = session.log.filter(({ kind }) => kind === 'step'), running = steps.findLast(({ state }) => state === 'run');
  const before = steps.filter(step => step !== running).slice(-STEPS_BEFORE).map(stepLine).join('');
  if (!isWorking(session)) return before || `<div class="stepline">${tr('agent.nothing_yet')}</div>`;
  return before + (running ? stepLine(running) : `<div class="stepline run" data-step="thinking">${busyDot()}<span>${tr('agent.thinking')}</span></div>`);
}
function planTile({ id, plan }) {
  if (!plan.length) return '';
  const done = plan.filter(({ status }) => status === 'completed').length, current = plan.find(({ status }) => status === 'in_progress');
  return `<div class="glance"><div class="r"><b class="g">${tr('agent.plan')}</b><small>${tr('settings.some_notices', { n: done, total: plan.length })}</small></div><div class="track"><i data-bar="${esc(id)}" style="width:${done / plan.length * 100}%"></i></div>${current ? `<small>${esc(current.content)}</small>` : ''}</div>`;
}
const totalChange = files => files.reduce((sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }), { added: 0, removed: 0 });
function resultTiles(session) {
  const files = changedFiles(session);
  return (files.length ? `<button class="glance r" data-do="agentfull"><b class="g">${tr('agent.files', { n: files.length })}</b>${changeCount(totalChange(files))}</button>` : '') + pullGlance(session);
}

/* ---------- the three moments ---------- */
const beside = (steps, side) => `<div class="card-body${side ? ' two' : ''}"><div class="card-steps">${steps}</div>${side ? `<div class="card-side">${side}</div>` : ''}</div>`;
const tilesRow = tiles => tiles && `<div class="results">${tiles}</div>`;
const MOMENTS = {
  asking: session => `<div class="asking">${askCard(session.asks[0])}</div>`,
  working(session) {
    const plan = planTile(session), tiles = resultTiles(session);
    return plan ? beside(stepLines(session), plan) + tilesRow(tiles) : beside(stepLines(session), tiles);
  },
  ready(session) {
    const answer = answerOf(session), tiles = resultTiles(session);
    return answer ? `<div class="agent-answer"><p>${esc(answer)}</p></div>${tilesRow(tiles)}` : beside(stepLines(session), tiles);
  }
};

MOMENTS.silent = MOMENTS.ready;

/* ---------- the others ---------- */
const MOOD_ORDER = ['asking', 'working', 'silent', 'ready'];
const byNeed = (a, b) => MOOD_ORDER.indexOf(agentMood(a)) - MOOD_ORDER.indexOf(agentMood(b)) || b.seenAt - a.seenAt;
const otherRow = session => `<button class="row other" data-do="agentpick:${esc(session.id)}">${brandLogo(session.agent, 'inline')}<span class="g">${esc(agentName(session))}${agentName(session) === session.project ? '' : `<small>${esc(session.project)}</small>`}</span>${moodBadge(session)}</button>`;
function otherSessions(shown) {
  const others = [...agentSessions.values()].filter(session => session !== shown).sort(byNeed);
  return others.length ? `<div class="group-title">${tr('agent.others')}</div><div class="card">${others.map(otherRow).join('')}</div>` : '';
}
function agentsNow() {
  const session = shownAgent();
  if (!session) return `<div class="zone">${tr(followedAgents().length ? 'agent.connected' : 'agent.none_followed')}</div>`;
  return `<div class="agent-now of-${session.agent}">${agentHead(session, bt('agentfull', 'expand', tr('agent.expand'), 'sm'))}${MOMENTS[agentMood(session)](session)}</div>${otherSessions(session)}`;
}
Object.assign(A, { agentfull() { S.exp = 'agentfull' }, agentcard() { S.exp = 'agent' } });
