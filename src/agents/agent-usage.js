/* How much of each agent's plan is left, one line for each limit. A number too old to be true is not shown. */

let planLimits = [], isAskingLimits = false;
/* each agent's program is asked, which takes a second or two; what was known stays on screen meanwhile */
async function readPlanLimits() {
  isAskingLimits = true;
  planLimits = await invoke('agent_limits', { agents: cfg.agents }) ?? [];
  isAskingLimits = false; draw();
}

/* ---------- when it renews ---------- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CLAUDE_TIME = /^(?:([a-z]{3})[a-z]* (\d{1,2})(?:,| at)? )?(\d{1,2})(?::(\d{2}))?\s?(am|pm)$/i;
/* "3:20pm (America/Sao_Paulo)" or "Dec 26, 9am (...)", as Claude Code writes it: always in English, in the user's own zone */
function claudeRenewal(text, now = new Date()) {
  const found = text.replace(/\s*\([^)]*\)$/, '').trim().match(CLAUDE_TIME);
  if (!found) return null;
  const [, month, day, hours, minutes = 0, half] = found, time = new Date(now);
  if (month) time.setMonth(MONTHS.indexOf(month.toLowerCase()), +day);
  time.setHours(hours % 12 + (half.toLowerCase() === 'pm' ? 12 : 0), +minutes, 0, 0);
  // Only a time that is past means tomorrow, and a date long past means next year.
  if (!month && time < now) time.setDate(time.getDate() + 1);
  if (month && now - time > 180 * 86400000) time.setFullYear(time.getFullYear() + 1);
  return time;
}
const lowerFirst = text => text[0].toLowerCase() + text.slice(1);
const renewalText = time => tr('usage.resets', { when: lowerFirst(whenText(+time)) });
function claudeResetText(reset) {
  const time = claudeRenewal(reset);
  return time ? lowerFirst(whenText(+time)) : reset;
}

/* ---------- each limit: { name, left, note }, with `left` null when there is nothing true to show ---------- */
const HOUR = 60, DAY = 24 * HOUR;
function windowName(minutes) {
  if (!minutes || minutes >= 28 * DAY) return tr('usage.month');
  if (minutes === 7 * DAY) return tr('usage.week');
  return minutes < DAY ? tr('usage.hours', { n: Math.round(minutes / HOUR) }) : tr('usage.days', { n: Math.round(minutes / DAY) });
}
const renewalOf = resets => resets == null ? new Date(NaN) : typeof resets === 'number' ? new Date(resets * 1000) : new Date(resets);
function fileLimit({ minutes, percent_left, resets }) {
  const renews = renewalOf(resets), name = windowName(minutes);
  if (renews < new Date()) return { name, left: null, note: tr('usage.use_again') };
  return { name, left: Math.round(percent_left), note: isNaN(renews) ? '' : renewalText(renews) };
}
const claudeLimit = ({ label: name, percent, reset }) => ({ name: label(name), left: 100 - percent, note: reset ? tr('usage.resets', { when: claudeResetText(reset) }) : '' });
const limitsOf = agent => agent === 'claude' ? (usage?.limits ?? []).map(claudeLimit) : planLimits.filter(limit => limit.agent === agent).map(fileLimit);

/* ---------- how it is shown ---------- */
/* the color always tells what is left, whichever of the two numbers the user prefers to read */
const leftColor = left => left <= 5 ? 'var(--bad,#ff5a4d)' : left <= 20 ? 'var(--warn,#ffb02e)' : 'var(--good,#4ade80)';
const shownShare = left => cfg.limitsas === 'used' ? 100 - left : left;
const shareText = left => tr(cfg.limitsas === 'used' ? 'usage.used' : 'usage.left', { percent: shownShare(left) });
const shareBar = left => `<i style="width:${shownShare(left)}%;background:${leftColor(left)}"></i>`;
const shareChoice = () => line(tr('usage.show_as'), seg('limitsas', [['used', tr('usage.as_used')], ['left', tr('usage.as_left')]]));

/* ---------- the page ---------- */
const limitRow = ({ name, left, note }) => `<div class="row"><span class="limit-name">${esc(name)}</span><div class="track">${left == null ? '' : shareBar(left)}</div><b class="num"${left != null && left <= 20 ? ` style="color:${leftColor(left)}"` : ''}>${left == null ? '' : shareText(left)}</b><small>${esc(note)}</small></div>`;
const CLAUDE_TROUBLES = { no_cli: 'usage.no_cli', login: 'usage.login', failed: 'usage.failed' };
function noLimits(agent) {
  if (agent !== 'claude' && isAskingLimits) return tr('usage.asking');
  if (EXPERIMENTAL_AGENTS.includes(agent)) return tr('usage.not_told');
  if (agent !== 'claude') return tr('usage.no_reading');
  return !usage ? tr('usage.loading') : usage.error ? tr(CLAUDE_TROUBLES[usage.error]) : tr('usage.no_reading');
}
function limitsCard(agent) {
  const limits = limitsOf(agent), retry = agent === 'claude' && usage?.error ? `<button class="p fix" data-do="refresh">${tr('common.retry')}</button>` : '';
  return `<div class="card limits"><div class="limits-of">${brandLogo(agent, 'inline')}<b>${BRAND_NAMES[agent]}</b></div>${limits.map(limitRow).join('') || `<div class="row"><span class="g wrap">${noLimits(agent)}</span>${retry}</div>`}</div>`;
}
/* Claude Code answers even when its conversations are not followed, but who does not use it need not hear it is missing */
const hasClaude = () => S.hooksOn || !!usage?.limits?.length;
const agentsLimits = () => [...(hasClaude() || !cfg.agents.length ? ['claude'] : []), ...cfg.agents].map(limitsCard).join('') + shareChoice();
