/* GitHub on the island: the closed view, and the card with what waits for the user beside their own pull requests. */

TABS.splice(TABS.findIndex(([tab]) => tab === 'claude') + 1, 0, ['github', 'pull']);
TAB_BADGES.github = () => github && !github.error ? github.waiting.length + github.inbox.length : 0;
const hasNothing = () => !github.waiting.length && !github.mine.length && !github.inbox.length;
const hasLists = () => githubOn() && !!github && !github.error && !hasNothing();
TAB_WIDTHS.github = () => hasLists() ? CARD_WIDTH : 460;

/* what to say of a pull request of the user's: the worst first */
function pullState({ url, draft, conflicts, review, checks }) {
  if (reruns.get(url) === 'busy') return ['redo', 'moving', tr('github.rerunning')];
  if (reruns.get(url) === 'failed') return ['x', 'bad', tr('github.rerun_refused')];
  if (checks.failed) return ['x', 'bad', tr('github.failed_checks', { n: checks.failed })];
  if (conflicts) return ['alert', 'warned', tr('github.conflicts')];
  if (areRunning(checks)) return ['redo', 'moving', tr('github.checks_done', checks)];
  if (review === 'CHANGES_REQUESTED') return ['alert', 'warned', tr('github.changes_asked')];
  if (draft) return ['pull', '', tr('github.draft')];
  if (review === 'REVIEW_REQUIRED') return ['pull', '', tr('github.waits_review')];
  return ['ok', 'good', tr('github.ready')];
}
const pullRow = (pull, [symbol, look, text], button = '') => `<div class="row pull"><span class="${look}">${I(symbol)}</span><button class="g" data-do="github:${esc(pull.url)}"><b>${esc(pull.title)}</b><small>${text}</small></button>${button}</div>`;
const myPull = pull => { const [symbol, look, text] = pullState(pull); return pullRow(pull, [symbol, look, `<span class="${look}">${text}</span> · ${whereIs(pull)}`], offersRerun(pull) ? bt('rerun:' + esc(pull.url), 'redo', tr('github.rerun'), 'sm') : '') };
const waitingPull = pull => pullRow(pull, ['pull', 'good', [whereIs(pull), esc(pull.author), ageOf(pull.asked_at)].filter(Boolean).join(' · ')]);
const REASON_TEXTS = { mention: 'github.mentioned', team_mention: 'github.mentioned', assign: 'github.assigned', comment: 'github.commented', author: 'github.commented' };
const inboxRow = entry => pullRow(entry, [REASONS_TO_TELL.includes(entry.reason) ? 'at' : 'chat', '', [tr(REASON_TEXTS[entry.reason] ?? 'github.updated'), whereIs(entry), ageOf(entry.at)].filter(Boolean).join(' · ')], bt('markread:' + entry.id, 'ok', tr('github.mark_read'), 'n sm'));
const pullList = (title, rows, empty) => `<div class="side-title"><b>${title}</b>${rows.length ? `<small>${rows.length}</small>` : ''}</div>${rows.join('') || `<div class="hint">${empty}</div>`}`;

const githubLists = () => `<div class="halves pulls"><div>${pullList(tr('github.waiting_you'), github.waiting.map(waitingPull), tr('github.nothing_waiting'))}${github.inbox.length ? pullList(tr('github.notifications'), github.inbox.map(inboxRow), '') : ''}</div>
  <div>${pullList(tr('github.yours'), github.mine.map(myPull), tr('github.no_pulls'))}</div></div>`;
const githubInvitation = () => `<div class="zone">${tr('github.invitation')}</div><div class="hint">${tr('github.how')}</div><button class="p a flat" data-do="githubswitch">${tr('github.start')}</button>`;
const GITHUB_PROBLEMS = { no_cli: ['github.no_cli', 'checkup', 'check.solve'], login: ['github.login', 'checkup', 'check.solve'], failed: ['github.failed', 'githubrefresh', 'common.retry'] };
function githubProblem() {
  const [text, act, button] = GITHUB_PROBLEMS[github.error];
  return `<div class="zone">${tr(text)}</div><button class="p a flat" data-do="${act}">${tr(button)}</button>`;
}
/* time since the last reading: now, 2 min ago */
values.githubage = () => ageText(githubAt);
const githubHead = extra => `<div class="card-head">${brandLogo('github', 'inline')}<span class="g">GitHub</span>${github && !github.error ? `<small>${github.stale ? tr('weather.offline') + ' ' : ''}${T('githubage')}</small>` : ''}${bt('githubrefresh', 'redo', tr('common.refresh'), 'n sm')}${extra}</div>`;
function githubCard(extra = '') {
  if (!githubOn()) return githubInvitation();
  if (!github) return `<div class="zone">${tr('github.loading')}</div>`;
  return githubHead(extra) + (github.error ? githubProblem() : hasNothing() ? `<div class="zone">${tr('github.all_clear')}</div>` : githubLists()) + `<button class="hint" data-do="githubswitch">${tr('github.stop')}</button>`;
}
H.github = () => githubCard();

const pullMark = ({ checks }) => checks.failed ? `<span class="bad">${I('x')}</span>` : areRunning(checks) ? `<span class="warned num">${checks.done}/${checks.total}</span>` : `<span class="good">${I('ok')}</span>`;
V['c-pull'] = () => { const pull = pullInFront(); return C(`${brandLogo('github', 'inline')}<span>#${pull.number}</span>${pullMark(pull)}`) };
V['x-pull'] = () => `<div class="x" style="--w:${TAB_WIDTHS.github()}px"><div class="pane">${githubCard(hub())}</div></div>`;
summary.pull = () => { const pull = pullInFront(); return [brandLogo('github', 'inline'), esc(pull.title), pullMark(pull)] };
