/* What the island knows of messages, agents and GitHub, for whoever asks: the answers it gives by itself
   (rick/hunch/hunch-answers.js) and Rick's AI (rick-sights.js) read it from here, so both say the same. */

/* ---------- messages: the first name, and never the text except to read it here ---------- */
const MOST_READ = 5;
const firstName = sender => sender.trim().split(/\s+/)[0];
/* [{ sender, app, n }], the newest first */
function sendersHeard() {
  const by = new Map();
  for (const { sender, app } of heardChats()) { const key = `${sender}|${app}`, before = by.get(key); by.delete(key); by.set(key, { sender, app, n: (before?.n ?? 0) + 1 }) }
  return [...by.values()].reverse();
}
const messagesFrom = words => heardChats().filter(({ sender }) => plainWord(words).split(/[^\p{L}\p{N}]+/u).includes(plainWord(firstName(sender)))).slice(-MOST_READ);
function newestMessages() { const all = heardChats(), last = all.at(-1); return all.filter(({ sender, app }) => sender === last.sender && app === last.app).slice(-MOST_READ) }
/* as it is read aloud, and what was read is no longer waiting */
function messagesAloud(found) {
  found.forEach(({ id }) => seenMessages.add(id));
  const names = new Set(found.map(({ sender }) => sender));
  return names.size === 1 ? `${firstName(found[0].sender)}: ${found.map(({ text }) => text).join('. ')}` : found.map(({ sender, text }) => `${firstName(sender)}: ${text}`).join('. ');
}

/* ---------- agents ---------- */
const agentsInUse = () => [...new Set([...(usage?.limits?.length ? ['claude'] : []), ...followedAgents()])];
/* [{ agent, name, left, note }] */
const limitsKnown = () => agentsInUse().flatMap(agent => limitsOf(agent).filter(({ left }) => left != null).map(limit => ({ agent, ...limit })));
const sessionsByNeed = () => [...agentSessions.values()].sort(byNeed);
/* the branch is read from the folder, and the first time it is not known yet */
async function branchNow(session) {
  const known = branchOf(session);
  if (known || !session.folder) return known?.name ?? null;
  await readBranch(session.folder, null);
  return knownBranches.get(session.folder)?.branch?.name ?? null;
}
const readAgents = async () => { forgetOldSessions(); await readPlanLimits() };

/* ---------- GitHub ---------- */
const numberOf = ({ number, url }) => number ?? (+(url.match(/\/(?:pull|issues)\/(\d+)$/)?.[1] ?? 0) || null);
const isIn = (repository, wanted) => !wanted || plainWord(repository).includes(plainWord(wanted).trim());
/* a pull request or a conversation the island already has, never an address made up by an AI */
const githubNamed = ({ number, repository }, among = [...github?.mine ?? [], ...github?.waiting ?? [], ...github?.inbox ?? []]) => {
  const found = among.filter(item => numberOf(item) === number && isIn(item.repository, repository));
  return [...new Map(found.map(item => [item.url, item])).values()];
};
const githubTitle = item => `${numberOf(item) ? `#${numberOf(item)} ` : ''}${item.title}`;
const pullWords = pull => pullState(pull)[2];
