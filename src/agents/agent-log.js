/* What each agent's conversation holds, built entry by entry from what the native side reads. */

const LOG_KEPT = 240;
const agentSessions = new Map();
/* what is known of the ones that ended: gone on with, their file does not tell it again */
const endedSessions = new Map();
function sessionOf(id, agent) {
  if (!agentSessions.has(id)) agentSessions.set(id, { id, agent, project: '', folder: '', title: '', request: '', since: 0, log: [], plan: [], asks: [], turn: 0, working: false, seenAt: 0, ...endedSessions.get(id) });
  endedSessions.delete(id);
  return agentSessions.get(id);
}
function endSession({ id, project, folder, title, request }) {
  agentSessions.delete(id);
  endedSessions.set(id, { project, folder, title, request });
}

/* One closed by force never says goodbye: a day later nobody is waiting for it. If it goes on, it is told again. */
const FORGOTTEN_AFTER_MS = 24 * 3600000;
function forgetOldSessions(now = Date.now()) {
  for (const { id, asks, seenAt } of agentSessions.values()) if (!asks.length && now - seenAt > FORGOTTEN_AFTER_MS) agentSessions.delete(id);
}

/* a plan comes whole, or as steps forward in the one already known */
function changedPlan(plan, change) {
  if (change.items) return change.items.map(({ content, status }) => ({ content, status }));
  const next = plan.map(item => ({ ...item }));
  const start = item => { if (item) item.status = 'in_progress' };
  if (change.advance) {
    next.filter(item => item.status === 'in_progress').forEach(item => item.status = 'completed');
    start(next.find(item => item.status === 'pending'));
  }
  (change.done ?? []).forEach(number => { if (next[number - 1]) next[number - 1].status = 'completed' });
  if (change.start) start(next[change.start - 1]);
  return next;
}
/* the first line of what was asked first, to call the conversation by; what the agent adds on its own starts with a tag */
const requestName = text => { const line = text.trim().split('\n')[0].trim(); return line.startsWith('<') ? '' : line.slice(0, 120) };
const finishSteps = session => session.log.forEach(entry => { if (entry.state === 'run') entry.state = 'ok' });

const ENTRY_KINDS = {
  user(session, { text }) { session.turn++; session.request ||= requestName(text); finishSteps(session); session.log.push({ kind: 'user', text }) },
  say(session, { text }) { session.log.push({ kind: 'say', text }) },
  say_more(session, { text }) {
    const last = session.log.at(-1);
    if (last?.kind === 'say') last.text += text; else if (text.trim()) session.log.push({ kind: 'say', text });
  },
  step(session, { call, tool, title, detail }) { session.log.push({ kind: 'step', call, tool, title, detail, state: 'run', output: '', files: [], turn: session.turn }) },
  done(session, { call, ok, output, files }) {
    const step = session.log.findLast(entry => entry.call === call);
    if (step) Object.assign(step, { state: ok ? 'ok' : 'fail', output: output || step.output, files: [...step.files, ...files] });
  },
  plan(session, { change }) { session.plan = changedPlan(session.plan, change) },
  title(session, { text }) { session.title = text },
  folder(session, { path }) { session.folder = path; session.project = base(path) },
  working(session, { on }) { session.working = on; if (!on) finishSteps(session) }
};
/* returns whether the agent finished just now */
function takeNews({ agent, session: id, entries, first, quiet_ms = 0 }) {
  const session = sessionOf(id, agent), wasWorking = session.working;
  if (first) Object.assign(session, { log: [], plan: [], turn: 0, request: '' });
  for (const entry of entries) ENTRY_KINDS[entry.kind]?.(session, entry);
  session.log = session.log.slice(-LOG_KEPT);
  session.seenAt = Date.now() - quiet_ms;
  if (first) session.since = 0; else if (wasWorking !== session.working || entries.some(({ kind }) => kind === 'user')) session.since = session.seenAt;
  return !first && wasWorking && !session.working;
}

/* the files changed since the user's last message, each with everything done to it */
function changedFiles(session) {
  const files = new Map();
  for (const step of session.log) for (const file of step.turn === session.turn ? step.files ?? [] : []) {
    const known = files.get(file.path) ?? { path: file.path, added: 0, removed: 0, lines: [] };
    files.set(file.path, { path: file.path, added: known.added + file.added, removed: known.removed + file.removed, lines: [...known.lines, ...(known.lines.length ? ['...'] : []), ...file.lines] });
  }
  return [...files.values()];
}
