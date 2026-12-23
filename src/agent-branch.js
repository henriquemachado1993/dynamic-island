/* Where the agent's work goes: the branch of its folder, what was not sent yet and the pull request it belongs to. */

Object.assign(P, { branch: '<circle cx="7" cy="5.500" r="2.300"/><circle cx="7" cy="18.500" r="2.300"/><circle cx="17" cy="8.500" r="2.300"/><path d="M7 7.800v8.400M17 10.800c0 3.500-4 3-7 4.200"/>' });
const BRANCH_KEPT_MS = 10000;
/* by folder: { at, steps, branch } */
const knownBranches = new Map();
/* asked again after new steps, and never more than once in a while */
function branchOf({ folder, log }) {
  if (!folder) return null;
  const known = knownBranches.get(folder);
  if (!known || (known.steps !== log.length && Date.now() - known.at > BRANCH_KEPT_MS)) readBranch(folder, log.length, known?.branch ?? null);
  return knownBranches.get(folder).branch;
}
async function readBranch(folder, steps, branch) {
  knownBranches.set(folder, { at: Date.now(), steps, branch });
  const found = await invoke('branch_of', { folder }) ?? null;
  knownBranches.get(folder).branch = found;
  if (JSON.stringify(found) !== JSON.stringify(branch)) draw();
}
const sameRepository = (a, b) => a.toLowerCase() === b.toLowerCase();
const pullOf = branch => branch?.repository && githubOn() ? github?.mine.find(pull => pull.branch === branch.name && sameRepository(pull.repository, branch.repository)) : undefined;
const unsentText = ({ unsent }) => unsent == null ? tr('branch.never_sent') : unsent ? tr('branch.unsent', { n: unsent }) : tr('branch.all_sent');
const branchLine = session => { const branch = branchOf(session); return branch ? `${I('branch')}<span>${esc(branch.name)}</span><small>${unsentText(branch)}</small>` : '' };
function pullGlance(session) {
  const pull = pullOf(branchOf(session));
  if (!pull) return '';
  const [symbol, look, text] = pullState(pull);
  return `<div class="glance r"><span class="${look}">${I(symbol)}</span><span class="g"><b>PR #${pull.number}</b><small class="${look}">${text}</small></span><button class="p fix" data-do="github:${esc(pull.url)}">${tr('github.open')}</button></div>`;
}
/* the same, as one line beside the whole conversation */
function pullLine(session) {
  const pull = pullOf(branchOf(session));
  if (!pull) return '';
  const [symbol, look, text] = pullState(pull);
  return `<div class="side-title"><b>PR #${pull.number}</b></div><button class="changed-file" data-do="github:${esc(pull.url)}"><span class="${look} mark">${I(symbol)}</span><span>${text}</span></button>`;
}
