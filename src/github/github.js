/* GitHub: what the user's gh reads, what is news in it, and the few actions the island offers. */

Object.assign(P, { pull: '<circle cx="6" cy="6" r="2.500"/><circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="M6 8.500v7M18 15.500V9a3 3 0 0 0-3-3h-3M14.500 3.500L12 6l2.500 2.500"/>', at: '<circle cx="12" cy="12" r="3.500"/><path d="M15.500 8.500V13a2.500 2.500 0 0 0 5 0v-1a8.500 8.500 0 1 0-3.500 6.900"/>' });
/* a result stays on the closed island for a moment; a check that stopped moving leaves it */
const RESULT_SHOWN_MS = 120000, STUCK_MS = 1200000, RERUN_STARTS_MS = 5000;
/* { mine, waiting, inbox, error } from github/mod.rs, or null before the first reading */
let github = null, githubAt = 0;
/* by address: how far its checks were, since when, and when they ended */
const checkProgress = new Map();
/* by address: 'busy' or 'failed' */
const reruns = new Map();
const githubOn = () => cfg.github && tabOn('github');
const askGithub = () => invoke('github_watch', { wanted: githubOn() });
/* each reading starts a program, so the native side does it every three minutes; each minute only while someone waits for it */
const WAITING_MS = 60000;
const isAwaited = () => !!github?.mine?.some(pull => areRunning(pull.checks)) || S.exp === 'pull' || (S.exp === 'hub' && S.tab === 'github');
setInterval(() => { if (githubOn() && isAwaited()) askGithub() }, WAITING_MS);

/* ---------- checks in progress ---------- */
const areRunning = ({ total, done }) => done < total;
function followChecks(pulls, now = Date.now()) {
  for (const { url, checks } of pulls) {
    const past = checkProgress.get(url), step = `${checks.done}/${checks.total}/${checks.failed}`;
    if (past?.step === step) continue;
    checkProgress.set(url, { step, since: now, endedAt: past && !past.endedAt && !areRunning(checks) && past.running ? now : 0, running: areRunning(checks) });
  }
  for (const url of checkProgress.keys()) if (!pulls.some(pull => pull.url === url)) checkProgress.delete(url);
}
/* the pull request worth a place on the closed island */
function pullInFront(now = Date.now()) {
  if (!githubOn() || !github) return;
  const progress = pull => checkProgress.get(pull.url) ?? {};
  return github.mine.find(pull => areRunning(pull.checks) && now - progress(pull).since < STUCK_MS)
    ?? github.mine.find(pull => progress(pull).endedAt && now - progress(pull).endedAt < RESULT_SHOWN_MS);
}
listen('github', reading => {
  // A reading already on its way when it was turned off.
  if (!githubOn()) return;
  // Offline for a minute is not a reason to empty the lists.
  if (reading.error === 'failed' && github && !github.error) { github.stale = true; return draw() }
  const before = github?.error ? null : github;
  // Without an answer about the notifications, the ones already known stay: an empty list would make them all news later.
  const inboxRead = !!reading.inbox || !!before?.inboxRead;
  github = { ...reading, inbox: reading.inbox ?? before?.inbox ?? [], inboxRead }; githubAt = Date.now();
  if (!reading.error) {
    reruns.clear();
    followChecks(reading.mine);
    for (const [kind, data] of githubNews(before, github)) flash(kind, 9000, data);
  }
  draw();
});

/* ---------- notices ---------- */
const whereIs = ({ repository, number }) => esc(repository.split('/').pop()) + (number ? ` #${number}` : '');
const openButton = url => `<button class="p a fix" data-do="github:${esc(url)}">${tr('github.open')}</button>`;
const canRerun = ({ checks }) => checks.failed_runs.length > 0 && !areRunning(checks);
const offersRerun = pull => canRerun(pull) && !reruns.has(pull.url);
const rerunButton = pull => offersRerun(pull) ? `<button class="p fix" data-do="rerun:${esc(pull.url)}">${tr('github.rerun')}</button>` : '';
/* where comes first: a long title is what may be cut */
const noticeLine = item => [whereIs(item), ageOf(item.asked_at ?? item.at), esc(item.title)].filter(Boolean).join(' · ');
N.review = pull => [I('pull'), esc(tr('github.asks_review', { author: pull.author })), noticeLine(pull), openButton(pull.url), 460];
N.cifailed = pull => [`<span class="bad">${I('x')}</span>`, tr('github.failed_notice'), noticeLine(pull), rerunButton(pull) + openButton(pull.url), 500];
N.mention = entry => [I('at'), tr(entry.reason === 'assign' ? 'github.assigned' : 'github.mentioned'), noticeLine(entry), openButton(entry.url), 460];
const GITHUB_NOTICES = ['review', 'cifailed', 'mention'];
const leaveGithubNotice = () => { if (GITHUB_NOTICES.includes(S.note?.k)) next() };

/* ---------- actions ---------- */
async function rerunChecks(url) {
  const pull = github?.mine.find(pull => pull.url === url);
  if (!pull) return;
  reruns.set(url, 'busy');
  const done = await invoke('github_rerun', { repository: pull.repository, runs: pull.checks.failed_runs });
  if (done) setTimeout(askGithub, RERUN_STARTS_MS); else reruns.set(url, 'failed');
  draw();
}
Object.assign(A, {
  github(address) { invoke('github_open', { address }); leaveGithubNotice(); S.exp = null },
  rerun(url) { rerunChecks(url); leaveGithubNotice() },
  async markread(id) {
    if (!await invoke('github_mark_read', { id }) || !github) return;
    github.inbox = github.inbox.filter(entry => entry.id !== id); draw();
  },
  githubrefresh() { askGithub() },
  githubswitch() { cfg.github = !cfg.github; store('cfg', cfg); switchGithub() }
});
function switchGithub() {
  if (!githubOn()) { github = null; checkProgress.clear(); reruns.clear(); waiting = waiting.filter(notice => !GITHUB_NOTICES.includes(notice.k)); leaveGithubNotice() }
  askGithub();
}
SWITCHED.github = switchGithub;
