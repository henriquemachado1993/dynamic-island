/* The open conversation: what was said and done on the left; plan and changed files on the right. */

const STEP_KINDS = {
  bash: 'run', powershell: 'run', shell: 'run', exec: 'run', read: 'read', view: 'read', notebookread: 'read', edit: 'edit', multiedit: 'edit', notebookedit: 'edit', str_replace: 'edit', apply_patch: 'edit',
  write: 'create', create: 'create', grep: 'search', glob: 'search', rg: 'search', webfetch: 'web', websearch: 'web', web_fetch: 'web', agent: 'agent', task: 'agent'
};
const STEP_SYMBOLS = { run: 'terminal', read: 'note', edit: 'pencil', create: 'pencil', search: 'lens', web: 'globe', agent: 'agent', other: 'tool' };
Object.assign(P, {
  terminal: '<path d="M4 5h16v14H4zM7.500 9.500l3 2.500-3 2.500M12.500 15h4"/>', pencil: '<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/>', lens: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c3 2.500 3 14.500 0 17M12 3.500c-3 2.500-3 14.500 0 17"/>', tool: '<path d="M14.500 5.500a4.500 4.500 0 0 0-5.500 6L4 16.500 7.500 20l5-5a4.500 4.500 0 0 0 6-5.500L16 12l-4-4z"/>', file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>'
});
const oneLine = text => text.replace(/\s+/g, ' ').trim();
const stepKind = step => STEP_KINDS[step.tool.toLowerCase()] ?? 'other';
function stepTitle(step) {
  if (step.title) return step.title;
  const kind = stepKind(step), what = ['read', 'edit', 'create'].includes(kind) ? step.detail.split(', ').map(base).join(', ') : oneLine(step.detail);
  return kind === 'other' ? `${step.tool} ${what}`.trim() : tr('tool.' + kind, { what });
}
const localPath = (session, path) => { const clean = path.replaceAll('/', '\\'), folder = session.folder.replaceAll('/', '\\') + '\\'; return clean.toLowerCase().startsWith(folder.toLowerCase()) ? clean.slice(folder.length) : clean };
const changeCount = ({ added, removed }) => `<span class="count-lines">${added ? `<i class="plus">+${added}</i>` : ''}${removed ? `<i class="minus">−${removed}</i>` : ''}</span>`;
const DIFF_LOOKS = { '+': 'plus', '-': 'minus' };
const diffLines = lines => `<pre class="cmd diff">${lines.map(line => `<span class="${DIFF_LOOKS[line[0]] ?? ''}">${esc(line) || ' '}</span>`).join('')}</pre>`;

/* ---------- steps, gathered like "ran 3 commands, edited 2 files" ---------- */
const openSteps = new Set();
function stepsSummary(steps) {
  const counts = {};
  for (const step of steps) counts[stepKind(step)] = (counts[stepKind(step)] ?? 0) + 1;
  const text = Object.entries(counts).map(([kind, n]) => tr('steps.' + kind, { n })).join(', ');
  return text[0].toUpperCase() + text.slice(1);
}
function stepRow(session, step) {
  const open = openSteps.has(step.call), detail = [step.detail, step.output].filter(Boolean).join('\n\n');
  return `<button class="step-row ${step.state}" data-do="step:${esc(step.call)}" aria-expanded="${open}">${I(STEP_SYMBOLS[stepKind(step)])}<span>${esc(stepTitle(step))}</span>${step.files.map(changeCount).join('')}</button>
    ${open ? `${detail ? `<pre class="cmd">${esc(detail)}</pre>` : ''}${step.files.map(file => `<div class="file-name">${esc(localPath(session, file.path))}</div>${diffLines(file.lines)}`).join('')}` : ''}`;
}
function stepsBlock(session, steps) {
  const id = 'group-' + steps[0].call, open = openSteps.has(id), running = steps.filter(step => step.state === 'run');
  const shown = open ? steps : running;
  return `<div class="steps-block"><button class="steps-head" data-do="step:${esc(id)}" aria-expanded="${open}">${I(open ? 'dn' : 'more')}<span>${stepsSummary(steps)}</span>${steps.some(step => step.state === 'fail') ? `<i class="minus">${tr('steps.failed', { n: steps.filter(step => step.state === 'fail').length })}</i>` : ''}</button>${shown.map(step => stepRow(session, step)).join('')}</div>`;
}

/* ---------- the conversation ---------- */
const sayHtml = new WeakMap();
function said(entry) {
  if (!sayHtml.has(entry)) sayHtml.set(entry, `<div class="said-text">${markdown(entry.text)}</div>`);
  return sayHtml.get(entry);
}
function conversation(session) {
  const blocks = [];
  let steps = [];
  const closeSteps = () => { if (steps.length) blocks.push(stepsBlock(session, steps)); steps = [] };
  for (const entry of session.log) {
    if (entry.kind === 'step') { steps.push(entry); continue }
    closeSteps();
    blocks.push(entry.kind === 'user' ? `<div class="asked">${esc(entry.text)}</div>` : said(entry));
  }
  closeSteps();
  if (session.working && !session.asks.length && session.log.at(-1)?.state !== 'run') blocks.push(`<div class="thinking"><span class="spin">${brandLogo(session.agent, 'inline')}</span>${tr('agent.thinking')}</div>`);
  return blocks.join('') || `<div class="hint">${tr('agent.nothing_yet')}</div>`;
}
function openFile(session, file) {
  return `<div class="talk"><button class="steps-head" data-do="agentfile:">${I('back')}<span>${esc(localPath(session, file.path))}</span>${changeCount(file)}</button>${diffLines(file.lines)}</div>`;
}

/* ---------- plan and files ---------- */
const PLAN_SYMBOLS = { completed: 'ok', in_progress: 'play', pending: 'circle' };
P.circle = '<circle cx="12" cy="12" r="6"/>';
function planCard({ plan }) {
  if (!plan.length) return '';
  const done = plan.filter(item => item.status === 'completed').length;
  return `<div class="side-title"><b>${tr('agent.plan')}</b><small>${tr('settings.some_notices', { n: done, total: plan.length })}</small></div>${plan.map(({ content, status }) => `<div class="plan-item ${status}">${I(PLAN_SYMBOLS[status] ?? 'circle')}<span>${esc(content)}</span></div>`).join('')}`;
}
function filesCard(session, files) {
  if (!files.length) return '';
  const total = { added: files.reduce((sum, file) => sum + file.added, 0), removed: files.reduce((sum, file) => sum + file.removed, 0) };
  return `<div class="side-title"><b>${tr('agent.files', { n: files.length })}</b>${changeCount(total)}</div>${files.map((file, i) => `<button class="changed-file" data-do="agentfile:${i}" aria-pressed="${S.agentFile === file.path}" title="${esc(localPath(session, file.path))}">${I('file')}<span>${esc(base(file.path))}</span>${changeCount(file)}</button>`).join('')}`;
}

/* ---------- the panel ---------- */
const shownAgent = () => agentSessions.get(S.agentId) ?? frontAgent() ?? [...agentSessions.values()].sort((a, b) => b.seenAt - a.seenAt)[0];
const agentState = session => tr(session.asks.length ? 'agent.state_asking' : session.working ? 'agent.state_working' : 'agent.state_ready');
const sessionTabs = shown => agentSessions.size < 2 ? '' : `<div class="session-tabs">${[...agentSessions.values()].map(session => `<button data-do="agentpick:${esc(session.id)}" aria-pressed="${session === shown}">${brandLogo(session.agent, 'inline')}<span>${esc(session.title || session.project)}</span>${session.working ? '<i class="busy"></i>' : ''}</button>`).join('')}</div>`;
function agentPanel(corner = '') {
  const session = shownAgent();
  if (!session) return '';
  const files = changedFiles(session), file = files.find(({ path }) => path === S.agentFile);
  const aside = planCard(session) + filesCard(session, files);
  return `${sessionTabs(session)}<div class="r agent-head"><span class="${session.working ? 'spin' : ''}">${brandLogo(session.agent)}</span><div class="g"><b>${esc(session.title || session.project)}</b><small>${esc([BRAND_NAMES[session.agent], session.title && session.project].filter(Boolean).join(' · '))}</small></div><small>${agentState(session)}</small>${corner}</div>
    <div class="agent-body${aside ? ' with-aside' : ''}" style="--tall:${panelHeight()}px"><div class="agent-main">${file ? openFile(session, file) : `<div class="talk">${conversation(session)}</div>`}${session.asks.map(ask => `<div class="asking">${askCard(ask)}</div>`).join('')}</div>${aside ? `<div class="aside">${aside}</div>` : ''}</div>`;
}
Object.assign(A, {
  step(id) { if (!openSteps.delete(id)) openSteps.add(id); S.reading = true; setTimeout(() => S.reading = false) },
  agentpick(id) { S.agentId = id; S.agentFile = null },
  agentfile(i) { const session = shownAgent(); S.agentFile = i === '' ? null : changedFiles(session)[i].path }
});
