/* A permission request of Claude Code or Codex: what it wants to do, all of it, and the answers. When they are taken is in ask-guard.js. */

/* "mcp__claude_ai_Gmail__send_message" is Gmail: send message */
function toolName(tool) {
  const [, server, action] = tool.match(/^mcp__(.+?)__(.+)$/) ?? [], plainWords = text => text.replace(/_/g, ' ').trim();
  return server ? `${plainWords(server.replace(/^claude_ai_/, ''))}: ${plainWords(action)}` : tool;
}
const askTitle = ask => { const kind = stepKind(ask), agent = BRAND_NAMES[ask.agent]; return kind === 'other' ? tr('ask.other', { agent, tool: esc(toolName(ask.tool)) }) : tr('ask.' + kind, { agent }) };

/* ---------- what it would do ---------- */
/* A command comes as text and everything else as JSON (agents.rs). Cut, it is not JSON any more and shows as it came. */
const SHELL_TOOLS = ['Bash', 'PowerShell'];
function askFields({ tool, detail, too_long }) {
  if (too_long || SHELL_TOOLS.includes(tool)) return null;
  try { const fields = JSON.parse(detail); return fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : null } catch { return null }
}
const textLines = text => text === '' ? [] : text.split('\n');
const marked = (mark, lines) => lines.map(line => mark + line);
/* only what changes is marked; what stays around it is there to find the place */
function editLines(before, after) {
  const old = textLines(before), fresh = textLines(after), shortest = Math.min(old.length, fresh.length);
  let start = 0, end = 0;
  while (start < shortest && old[start] === fresh[start]) start++;
  while (end < shortest - start && old.at(-1 - end) === fresh.at(-1 - end)) end++;
  return [...marked(' ', old.slice(0, start)), ...marked('-', old.slice(start, old.length - end)), ...marked('+', fresh.slice(start, fresh.length - end)), ...marked(' ', old.slice(old.length - end))];
}
const isEdit = edit => typeof edit?.old_string === 'string' && typeof edit.new_string === 'string';
/* the change of a file and the fields still to be told, or null when it does not come as expected */
function fileChange(tool, { file_path, ...rest }) {
  if (typeof file_path !== 'string') return null;
  if (tool === 'Write' && typeof rest.content === 'string') { const { content, ...others } = rest; return { path: file_path, parts: [marked('+', textLines(content))], others } }
  if (tool === 'Edit' && isEdit(rest)) { const { old_string, new_string, ...others } = rest; return { path: file_path, parts: [editLines(old_string, new_string)], others } }
  return null;
}
/* Codex sends the changes of one or more files as a single text, already with its marks */
const isPatch = (tool, { command }) => tool === 'apply_patch' && typeof command === 'string';
const fieldText = value => typeof value === 'string' ? value : JSON.stringify(value, null, 2);
const fieldRow = ([name, value]) => `<div class="ask-field"><small>${esc(name.replace(/_/g, ' '))}</small><span>${esc(fieldText(value))}</span></div>`;
/* off is how it is without being asked for */
const isTold = ([name, value]) => !(name === 'replace_all' && value === false);
function askBody(ask) {
  const fields = askFields(ask);
  if (!fields) return `<pre>${esc(ask.detail)}${ask.too_long ? '\n...' : ''}</pre>`;
  if (isPatch(ask.tool, fields)) { const { command, ...others } = fields; return `<pre class="diff">${diffSpans(textLines(command))}</pre>${Object.entries(others).map(fieldRow).join('')}` }
  const change = fileChange(ask.tool, fields);
  if (!change) return Object.entries(fields).map(fieldRow).join('');
  return `<div class="ask-file">${esc(change.path)}</div>${change.parts.map(lines => `<pre class="diff">${diffSpans(lines)}</pre>`).join('')}${Object.entries(change.others).filter(isTold).map(fieldRow).join('')}`;
}
/* what a command asks for besides itself; one without a text of its own shows as it came */
const EXTRA_TEXTS = { dangerouslyDisableSandbox: 'ask.no_sandbox', run_in_background: 'ask.background' };
const askExtras = ({ extras = [] }) => extras.map(([name, value]) => `<div class="hint warned">${EXTRA_TEXTS[name] && value === 'true' ? tr(EXTRA_TEXTS[name]) : esc(`${name}: ${value}`)}</div>`).join('');

/* ---------- the answers ---------- */
/* The two usual ones first and always in the same order; the others are smaller, away from them. What allows starts
   turned off: ask-guard.js turns it on once everything was in view. */
const APPROVALS = ['allow', 'always'];
const answerButton = (ask, verdict, name, look = 'p') => `<button class="${look}" data-do="ask:${ask.ask},${verdict}"${APPROVALS.includes(verdict) ? ' disabled' : ''}${verdict === 'always' ? ` data-tip="${tr('agent.always_hint')}"` : ''}>${tr(name)}</button>`;
const canAlways = ({ always = [], too_long }) => always.length > 0 && !too_long;
const alwaysHint = ask => canAlways(ask) ? `<div class="hint always">${tr('agent.always_saves', { rules: esc(ask.always.join(', ')) })}</div>` : '';
const askButtons = ask => `<div class="r answers">${ask.too_long ? '' : answerButton(ask, 'allow', 'agent.allow', 'p a')}${answerButton(ask, 'deny', 'agent.deny')}<span class="g"></span>${canAlways(ask) ? answerButton(ask, 'always', 'agent.always', 'quiet-act') : ''}${answerButton(ask, 'terminal', 'agent.in_terminal', 'quiet-act')}</div>`;

/* which one this is, when others wait behind it */
function askPlace({ ask }) {
  const all = [...agentSessions.values()].flatMap(({ asks }) => asks.map(other => other.ask)).sort((a, b) => a - b);
  return all.length > 1 && all.includes(ask) ? `<span class="ask-place num">${tr('settings.some_notices', { n: all.indexOf(ask) + 1, total: all.length })}</span>` : '';
}
const askCard = ask => `<div data-asking="${ask.ask}"><div class="r"><span class="hand">${I('hand')}</span><div class="g"><b>${askTitle(ask)}</b><small>${tr('ask.folder', { folder: esc(ask.project) })}</small></div>${askPlace(ask)}</div>
  <div class="ask-whole"><div class="cmd ask-text">${askBody(ask)}</div><button class="ask-more" data-do="askmore:${ask.ask}" hidden></button></div>${ask.too_long ? `<div class="hint">${tr('agent.too_long')}</div>` : ''}${askExtras(ask)}${askButtons(ask)}${alwaysHint(ask)}</div>`;
V.ask = () => `<div class="x note" style="--w:${askWidth(S.note.data)}px">${askCard(S.note.data)}</div>`;
N.ask = ask => [I('hand'), tr('now.agent_asks', { agent: BRAND_NAMES[ask.agent] }), esc(ask.tool), `<button class="p" style="flex:none" data-do="agents">${tr('common.view')}</button>`];
