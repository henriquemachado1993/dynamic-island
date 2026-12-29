/* The step of the introduction for who codes: following the agents that are on this computer, and installing others. */

const codingAgents = () => ['claude', ...FILE_AGENTS];
const claudeFollowed = () => S.leavingClaude ? disconnectRow() : followRow('claude', !!S.hooksOn, S.hooksOn ? 'leaveclaude' : 'hooks:on') + connectHint();
const agentFollowed = agent => agent === 'claude' ? claudeFollowed() : followRow(agent, cfg.agents.includes(agent), 'follow:' + agent);

/* Who installs an agent here wants to follow it. Not Claude Code: that changes a file of the user, so it has its own switch. */
const followedOnceHere = new Set();
function agentToInstall(agent) {
  const row = { ...checkInstalled(agent, false), lead: brandLogo(agent) }, { confirm } = row;
  return checkRow(confirm ? { ...row, text: tr('agent.gives_' + agent), confirm: { ...confirm, fix: { ...confirm.fix, act: 'welcomeinstall:' + agent } } } : row);
}
WHEN_HELPED.push((helper, doing, done) => {
  if (doing !== 'installing' || !followedOnceHere.delete(helper) || !done || helper === 'claude' || cfg.agents.includes(helper)) return;
  A.follow(helper); draw();
});
A.welcomeinstall = agent => { followedOnceHere.add(agent); A.install(agent) };

function githubFollowed() {
  const missing = checkInstalled('github', cfg.github);
  if (missing) return checkRow({ ...missing, lead: brandLogo('github') });
  return rowSaying('GitHub', tr('welcome.github_hint'), switchFor('githubswitch', cfg.github, 'GitHub'), brandLogo('github')) + (cfg.github && github?.error === 'login' ? checkRow(signedOut('github')) : '');
}
/* the ones not here wait folded, unless there is nothing else to see or something is going on with them */
function agentsFound() {
  if (!findings) return `<div class="zone">${tr('check.checking')}</div>`;
  const here = codingAgents().filter(agent => findings[agent]), missing = codingAgents().filter(agent => !findings[agent]);
  if (!here.length) return `<div class="hint">${tr('welcome.no_agents')}</div>` + missing.map(agentToInstall).join('') + githubFollowed();
  const isGoing = agent => helperDoing(agent) || installFailed(agent), waiting = missing.filter(agent => !isGoing(agent));
  return here.map(agentFollowed).join('') + missing.filter(isGoing).map(agentToInstall).join('')
    + (waiting.length ? foldRow('agents', tr('welcome.other_agents'), waiting.map(agent => BRAND_NAMES[agent]).join(', '), () => waiting.map(agentToInstall).join('')) : '') + githubFollowed();
}
