/* Which agents are followed, and what each one lets the island show. */

/* followed by reading their files; Claude Code is followed while its hooks are connected */
const FILE_AGENTS = ['codex', 'copilot', 'grok', 'antigravity'];
/* still to be tried by who uses them: the checkup speaks of them only to those */
const EXPERIMENTAL_AGENTS = ['grok', 'antigravity'];
const followedAgents = () => agentsOn() ? [...(S.hooksOn ? ['claude'] : []), ...cfg.agents] : [];
const followAgents = () => {
  for (const session of agentSessions.values()) if (!followedAgents().includes(session.agent)) agentSessions.delete(session.id);
  invoke('follow_agents', { agents: followedAgents() });
};

const followRow = (agent, on, act) => `<div class="row">${brandLogo(agent)}<span class="g wrap">${BRAND_NAMES[agent]}<small class="wrap">${tr('agent.gives_' + agent)}</small></span><button class="tog" role="switch" aria-checked="${on}" data-do="${act}" aria-label="${BRAND_NAMES[agent]}"></button></div>`;
/* one click would take the island out of the user's settings file */
const disconnectRow = () => `<div class="row">${brandLogo('claude')}<span class="g wrap">${tr('agent.disconnect_ask')}<small class="wrap">${tr('agent.disconnect_hint')}</small></span><button class="p fix" data-do="keephooks">${tr('check.cancel')}</button><button class="p a fix" data-do="hooks:off">${tr('agent.disconnect')}</button></div>`;
const connectHint = () => S.hooksOn ? '' : `<div class="hint">${tr('agent.connect_hint')}</div>${S.hooksError ? `<div class="hint">${tr('agent.connect_failed', { reason: esc(S.hooksError) })}</div>` : ''}`;
/* Codex is followed without touching it: answering is one more step, and it asks the user to trust the island too */
const codexAnswers = () => !cfg.agents.includes('codex') ? '' : `<div class="row under"><span class="g wrap">${tr('agent.codex_answers')}<small class="wrap">${tr(S.codexHooks ? 'agent.codex_trust' : 'agent.codex_hint')}</small></span><button class="tog" role="switch" aria-checked="${!!S.codexHooks}" data-do="codexhooks" aria-label="${tr('agent.codex_answers')}"></button></div>${S.codexError ? `<div class="hint">${tr('agent.connect_failed', { reason: esc(S.codexError) })}</div>` : ''}`;
const agentsFollowed = () => `<div class="hint">${tr('agent.follow_hint')}</div>`
  + (S.leavingClaude ? disconnectRow() : followRow('claude', !!S.hooksOn, S.hooksOn ? 'leaveclaude' : 'hooks:on')) + connectHint()
  + FILE_AGENTS.map(agent => followRow(agent, cfg.agents.includes(agent), 'follow:' + agent) + (agent === 'codex' ? codexAnswers() : '')).join('');
Object.assign(A, {
  leaveclaude() { S.leavingClaude = true },
  keephooks() { S.leavingClaude = false },
  follow(agent) { cfg.agents = cfg.agents.includes(agent) ? cfg.agents.filter(other => other !== agent) : [...cfg.agents, agent]; store('cfg', cfg); followAgents(); readPlanLimits() },
  async hooks(to) {
    S.hooksError = ''; S.leavingClaude = false;
    try { S.hooksOn = await T_.core.invoke('agent_hooks', { agent: 'claude', set: to === 'on' }) } catch (error) { console.error('agent hooks', error); S.hooksError = String(error) }
    followAgents(); draw();
  },
  async codexhooks() {
    S.codexError = '';
    try { S.codexHooks = await T_.core.invoke('agent_hooks', { agent: 'codex', set: !S.codexHooks }) } catch (error) { console.error('codex hooks', error); S.codexError = String(error) }
    draw();
  }
});
