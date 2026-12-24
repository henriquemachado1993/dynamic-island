/* What a conversation is called, how it is going and what it answered, the same way for every agent. */

/* only Claude Code names its conversations: for the others, what was asked first says it better than the folder */
const agentName = session => session.title || session.request || session.project;

/* without a word for this long, it may have been closed by force: nobody can tell that it still works */
const SILENT_AGENT_MS = 600000;
const isWorking = ({ working, seenAt }) => working && Date.now() - seenAt < SILENT_AGENT_MS;
const agentMood = session => session.asks.length ? 'asking' : isWorking(session) ? 'working' : session.working ? 'silent' : 'ready';
/* since when is not known for what was already going on before the island opened */
const minutesIn = ({ since }) => since && Date.now() - since >= 60000 ? ' · ' + playTime(Date.now() - since) : '';
const MOODS = {
  asking: () => I('hand') + tr('agent.asks_short'),
  working: session => `${agentSign(session.agent)}${tr('agent.state_working')}${minutesIn(session)}`,
  silent: ({ seenAt }) => `${tr('agent.state_silent')} · ${ageText(seenAt)}`,
  ready: ({ since }) => `${I('ok')}${tr('agent.state_ready')}${since ? ' · ' + ageText(since) : ''}`
};
const moodBadge = session => `<span class="mood is-${agentMood(session)}">${MOODS[agentMood(session)](session)}</span>`;

/* the start of the last answer, without its Markdown; nothing while the last word is the user's */
const LONGEST_ANSWER = 400;
function answerOf({ log }) {
  const last = log.findLast(({ kind }) => kind !== 'step');
  if (last?.kind !== 'say') return '';
  const text = last.text.replace(/```[\s\S]*?(```|$)/g, '').split('\n').filter(line => !line.trim().startsWith('|')).map(bareLine).filter(Boolean).join(' ');
  return text.length > LONGEST_ANSWER ? text.slice(0, LONGEST_ANSWER).trimEnd() + '...' : text;
}
