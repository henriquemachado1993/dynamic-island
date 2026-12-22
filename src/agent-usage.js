/* How much each agent's plan has left, one ring each. A number too old to be true is not shown. */

let planLimits = [];
async function readPlanLimits() { planLimits = await invoke('agent_limits', { agents: cfg.agents }) ?? []; draw() }
const resetTime = resets => typeof resets === 'number' ? new Date(resets * 1000) : new Date(resets);

/* { left, note }: `left` is null when there is nothing true to show */
function planLeft(agent) {
  if (agent === 'claude') {
    if (!usage || usage.error || !usage.limits.length) return { left: null, note: tr(usage ? 'usage.no_reading' : 'usage.reading') };
    const tightest = [...usage.limits].sort((a, b) => b.percent - a.percent)[0];
    return { left: 100 - tightest.percent, note: tightest.reset ? tr('usage.resets', { when: tightest.reset.replace(/\s*\([^)]*\)$/, '') }) : '' };
  }
  const limit = planLimits.find(limit => limit.agent === agent);
  if (!limit) return { left: null, note: tr('usage.no_reading') };
  const resets = resetTime(limit.resets);
  if (resets < new Date()) return { left: null, note: tr('usage.use_again') };
  return { left: Math.round(limit.percent_left), note: isNaN(resets) ? '' : tr('usage.resets', { when: dateText(resets, { day: '2-digit', month: '2-digit' }) }) };
}
const leftColor = left => left <= 5 ? '#ff5a4d' : left <= 20 ? '#ffb02e' : '#4ade80';
function planRing(agent) {
  const { left, note } = planLeft(agent), asking = [...agentSessions.values()].some(session => session.agent === agent && session.asks.length);
  const state = asking ? `<small class="needs">${tr('agent.asks_short')}</small>` : `<small>${left === null ? note : tr('usage.left', { percent: left })}</small>${left !== null && note ? `<small class="faint">${esc(note)}</small>` : ''}`;
  return `<button class="plan-ring" data-do="usageof:${agent}" aria-pressed="${S.usageOf === agent}"><span class="ring-box"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="33"/>${left === null ? '' : `<circle cx="36" cy="36" r="33" pathLength="100" stroke-dasharray="${left} 100" style="stroke:${leftColor(left)}"/>`}</svg>${brandLogo(agent)}${asking ? '<i class="alert-mark">!</i>' : ''}</span><b>${BRAND_NAMES[agent]}</b>${state}</button>`;
}
function usageCard() {
  const agents = ['claude', ...cfg.agents];
  return `<div class="plan-rings">${agents.map(planRing).join('')}</div>${S.usageOf === 'claude' ? claudeLimitRows() : ''}${followRow()}`;
}
Object.assign(A, { usageof(agent) { S.usageOf = S.usageOf === agent || agent !== 'claude' ? null : agent } });
