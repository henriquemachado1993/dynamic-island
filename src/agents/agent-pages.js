/* The agents tab, in three short pages: what goes on now, what is left of each plan and which agents are followed. */

const AGENT_PAGES = { now: ['agent.now', agentsNow], limits: ['agent.limits', agentsLimits], agents: ['agent.which', agentsFollowed] };
const agentPage = () => S.agentPage ?? (followedAgents().length ? 'now' : 'agents');
/* a question waiting is not missed from another page */
const waitingMark = page => page === 'now' && agentPage() !== 'now' && [...agentSessions.values()].some(({ asks }) => asks.length) ? '<i class="asks-mark"></i>' : '';
const agentPicker = () => `<div class="agent-pages"><div class="seg">${Object.entries(AGENT_PAGES).map(([page, [name]]) => `<button data-do="agentpage:${page}" aria-pressed="${page === agentPage()}">${tr(name)}${waitingMark(page)}</button>`).join('')}</div>${S.exp === 'agent' ? hub() : ''}</div>`;
const agentsPane = () => agentPicker() + AGENT_PAGES[agentPage()][1]();
H.claude = agentsPane;
V['x-agent'] = () => shownAgent() || agentPage() !== 'now' ? `<div class="x" style="--w:${CARD_WIDTH}px"><div class="pane">${agentsPane()}</div></div>` : V['x-hub']();
V['x-agentfull'] = () => shownAgent() ? `<div class="x" style="--w:${panelWidth()}px">${agentPanel(bt('agentcard', 'collapse', tr('agent.collapse'), 'n sm') + hub())}</div>` : V['x-hub']();

function openAgentPage(page) {
  S.agentPage = page; S.leavingClaude = false;
  if (page === 'limits') { askUsage(); readPlanLimits() }
}
PAGE_INSIDE.claude = agentPage;
TAB_SHOWN.claude = shown => { if (shown) forgetOldSessions(); else { S.agentPage = null; S.leavingClaude = false } };
LEAVE_PAGE.claude = () => {
  if (agentPage() === 'now' || !followedAgents().length) return false;
  openAgentPage('now');
  return true;
};
/* The closed island shows the agent in front, so opening it shows that one and not the last one picked. */
const openIsland = A.open;
A.open = () => { S.agentId = null; openIsland() };
Object.assign(A, {
  agentpage: openAgentPage,
  agents() { S.exp = 'agent'; S.agentPage = null; S.agentId = S.note?.data.session ?? null; if (S.note?.k === 'agentdone') next() },
  usage() { A.tab('claude'); openAgentPage('limits') }
});
