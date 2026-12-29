const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts, readSource } = require('../load-scripts.js');

const NOW = 1e12, minute = 60000;
function load({ hooksOn = true, agents = ['codex', 'copilot'] } = {}) {
  const heard = {}, asked = [], flashed = [];
  const known = {
    A: { open() { known.S.exp = 'agent' } }, H: {}, N: {}, P: {}, V: {}, S: { hooksOn, exp: 'hub', tab: 'claude' }, PAGE_INSIDE: {}, TAB_SHOWN: {}, LEAVE_PAGE: {}, summary: {}, cfg: { agents }, usage: null, waiting: [],
    Date: class extends Date { constructor(...given) { super(...(given.length ? given : [NOW])) } static now() { return NOW } },
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: name => `(${name})`, bt: act => `<button data-do="${act}">`, brandLogo: name => `[${name}]`,
    BRAND_NAMES: { claude: 'Claude', codex: 'Codex', copilot: 'Copilot' }, base: path => path.split(/[\\/]/).pop(), bareLine: line => line.replace(/\*\*|`/g, '').trim(), playTime: ms => ms / minute + ' min', ageText: at => `ago ${(NOW - at) / minute}`,
    agentSign: agent => `<sign ${agent}>`, busyDot: () => '(dot)', shineOf: () => '', branchLine: () => '', pullGlance: () => '', pullLine: () => '', agentsOn: () => true, allowed: () => true, askUsage() {}, draw() {}, store() {}, next() {}, hub: () => '', C: String, CARD_WIDTH: 640, askWidth: () => 560, panelWidth: () => 900, panelHeight: () => 300,
    flash: (kind, ms, data) => flashed.push([kind, data]), listen: (event, hear) => { heard[event] = hear }, invoke: async (command, given) => { asked.push([command, given]); return [] }, T_: { core: { invoke: async () => false } }, markdown: String
  };
  const island = loadScripts(['agent-log.js', 'agent-state.js', 'agent-panel.js', 'agent-card.js', 'agent-usage.js', 'agent-follow.js', 'agents.js', 'agent-ask.js', 'agent-pages.js'], known, ['forgetOldSessions', 'sessionOf', 'takeNews', 'agentName', 'answerOf', 'moodBadge', 'agentSessions', 'doingNow']);
  return { ...known, ...island, heard, asked, flashed };
}
const step = (call, detail) => ({ kind: 'step', call, tool: 'Bash', title: '', detail }), done = call => ({ kind: 'done', call, ok: true, output: '', files: [] });
const say = text => ({ kind: 'say', text }), user = text => ({ kind: 'user', text }), working = on => ({ kind: 'working', on });

test('a conversation without a name is called by what was asked first', () => {
  const { takeNews, sessionOf, agentName } = load(), session = sessionOf('s', 'codex');
  session.project = 'shop';
  assert.equal(agentName(session), 'shop');
  takeNews({ agent: 'codex', session: 's', entries: [user('<context>x</context>'), user('Page the orders\nplease'), user('and test it')] });
  assert.equal(agentName(session), 'Page the orders');
  session.title = 'Orders';
  assert.equal(agentName(session), 'Orders');
});

test('since when it works is told only when it was seen starting', () => {
  const { takeNews, sessionOf, moodBadge } = load(), session = sessionOf('s', 'codex');
  takeNews({ agent: 'codex', session: 's', entries: [working(true)], first: true });
  assert.equal(session.since, 0);
  assert.doesNotMatch(moodBadge(session), /min/);
  session.since = NOW - 3 * minute;
  assert.match(moodBadge(session), /state_working · 3 min/);
  takeNews({ agent: 'codex', session: 's', entries: [working(false)] });
  assert.match(moodBadge(session), /state_ready · ago 0/);
});

test('when it ends, the summary and the notice show what it answered', () => {
  for (const agent of ['claude', 'codex', 'copilot']) {
    const { takeNews, sessionOf, H, N } = load();
    takeNews({ agent, session: 's', entries: [user('fix it'), working(true), step('1', 'npm test'), done('1'), say('**Done**: <b> works\n```\ncode\n```\n| a | b |'), working(false)] });
    assert.match(H.claude(), /class="agent-answer"><p>Done: &lt;b> works<\/p>/);
    const [, title, text] = N.agentdone({ agent, session: 's', project: 'shop' });
    assert.match(title, /agent\.finished .*fix it/);
    assert.match(text, /Done: &lt;b> works/);
  }
});

test('an old answer is not taken for the one to the last request', () => {
  const { answerOf } = load();
  assert.equal(answerOf({ log: [say('old'), user('new')] }), '');
  assert.equal(answerOf({ log: [say('old'), user('new'), say('fresh'), { kind: 'step' }] }), 'fresh');
});

test('the step going on stands out, and Codex, which only tells finished ones, is thinking', () => {
  const { takeNews, sessionOf, H, doingNow } = load();
  takeNews({ agent: 'codex', session: 's', entries: [working(true), step('1', 'a'), done('1'), step('2', 'b'), done('2'), step('3', 'c'), done('3')] });
  assert.doesNotMatch(H.claude(), /did\.run a/);
  assert.match(H.claude(), /did\.run b.*did\.run c.*agent\.thinking/s);
  assert.equal(doingNow(sessionOf('s')), 'did.run c');
  takeNews({ agent: 'codex', session: 's', entries: [step('4', 'd')] });
  assert.match(H.claude(), /stepline run" data-step="4">\(dot\)<span>doing\.run d/);
});

test('the other conversations are listed, first the one that needs an answer', () => {
  const { sessionOf, S, H } = load();
  Object.assign(sessionOf('a', 'claude'), { title: 'front', working: true });
  Object.assign(sessionOf('b', 'copilot'), { title: 'finished', seenAt: 9 });
  Object.assign(sessionOf('c', 'codex'), { title: 'busy', working: true });
  Object.assign(sessionOf('d', 'claude'), { title: 'needs', asks: [{ ask: 1, agent: 'claude', tool: 'Bash', detail: 'x', project: 'p' }] });
  S.agentId = 'a';
  assert.deepEqual([...H.claude().matchAll(/agentpick:(\w)/g)].map(([, id]) => id), ['d', 'c', 'b']);
});

test('a permission says what is wanted, with the answers in one order everywhere', () => {
  const { heard, S, H, V } = load();
  S.exp = null; S.agentPage = 'limits';
  heard.agent({ event: 'PermissionRequest', agent: 'claude', session: 's', project: 'shop', tool: 'Bash', detail: '<rm>', ask: 7, always: ['Bash(npm run *)'], too_long: false });
  assert.equal(S.agentPage, null);
  S.exp = 'hub'; S.note = { data: { ask: 7, agent: 'claude', tool: 'Bash', detail: '<rm>', project: 'shop', always: ['Bash(npm run *)'] } };
  for (const html of [H.claude(), V.ask()]) {
    assert.match(html, /ask\.run Claude/);
    assert.match(html, /&lt;rm>/);
    assert.deepEqual([...html.matchAll(/ask:7,(\w+)/g)].map(([, answer]) => answer), ['allow', 'deny', 'always', 'terminal']);
  }
});

test('a request not shown whole cannot be allowed, only refused or taken to the terminal', () => {
  const { sessionOf, H } = load();
  sessionOf('s', 'claude').asks = [{ ask: 7, agent: 'claude', tool: 'mcp__x__send', detail: 'x', project: 'p', always: ['Bash(npm run *)'], too_long: true }];
  assert.match(H.claude(), /ask\.other Claude x: send/);
  assert.deepEqual([...H.claude().matchAll(/ask:7,(\w+)/g)].map(([, answer]) => answer), ['deny', 'terminal']);
});

test('Claude Code is disconnected only after a yes', async () => {
  const { A, S, H } = load();
  A.agentpage('agents');
  assert.doesNotMatch(H.claude(), /hooks:off/);
  A.leaveclaude();
  assert.match(H.claude(), /hooks:off/);
  A.keephooks();
  assert.doesNotMatch(H.claude(), /hooks:off/);
  A.leaveclaude(); await A.hooks('off');
  assert.equal(S.hooksOn, false);
  assert.match(H.claude(), /agent\.connect_hint/);
});

test('with nobody followed it opens where they are chosen, and leaving the tab goes back to now', () => {
  assert.match(load({ hooksOn: false, agents: [] }).H.claude(), /agentpage:agents" aria-pressed="true"/);
  const { A, H, TAB_SHOWN, LEAVE_PAGE } = load();
  A.agentpage('limits');
  assert.equal(LEAVE_PAGE.claude(), true);
  assert.equal(LEAVE_PAGE.claude(), false);
  A.agentpage('limits'); TAB_SHOWN.claude(false);
  assert.match(H.claude(), /agentpage:now" aria-pressed="true"/);
});

test('the steps of Grok read like those of the others', () => {
  const { takeNews, sessionOf, doingNow } = load({ agents: ['grok'] });
  const doing = (tool, detail) => { takeNews({ agent: 'grok', session: 'g', entries: [{ kind: 'step', call: tool, tool, title: '', detail }] }); return doingNow(sessionOf('g', 'grok')) };
  assert.equal(doing('run_terminal_command', 'npm test'), 'doing.run npm test');
  assert.equal(doing('search_replace', 'D:/shop/cart.js'), 'doing.edit cart.js');
});

test('the steps of Antigravity read like those of the others', () => {
  const { takeNews, sessionOf, doingNow } = load({ agents: ['antigravity'] });
  const doing = (tool, detail) => { takeNews({ agent: 'antigravity', session: 'v', entries: [{ kind: 'step', call: tool, tool, title: '', detail }] }); return doingNow(sessionOf('v', 'antigravity')) };
  assert.equal(doing('run_command', 'npm test'), 'doing.run npm test');
  assert.equal(doing('view_file', 'D:/shop/cart.js'), 'doing.read cart.js');
  assert.equal(doing('multi_replace_file_content', 'D:/shop/cart.js'), 'doing.edit cart.js');
});

test('opened from the closed island, it shows the one that asks and not the last one picked', () => {
  const { takeNews, heard, A, S, V } = load();
  for (const id of ['a', 'b']) takeNews({ agent: 'claude', session: id, entries: [user('task ' + id), working(true)] });
  A.agentpick('b');
  heard.agent({ event: 'PermissionRequest', agent: 'claude', session: 'a', project: 'shop', tool: 'Bash', detail: 'x', ask: 7 });
  S.exp = null; A.open();
  assert.match(V['x-agent'](), /ask:7,allow/);
});

test('one without a word for long does not say it works, and is forgotten a day later', () => {
  const { sessionOf, agentSessions, forgetOldSessions, moodBadge, H } = load();
  const quiet = Object.assign(sessionOf('q', 'claude'), { working: true, seenAt: NOW - 11 * minute });
  assert.match(moodBadge(quiet), /state_silent · ago 11/);
  assert.doesNotMatch(H.claude(), /<sign|agent\.thinking/);
  Object.assign(sessionOf('old', 'claude'), { working: true, seenAt: NOW - 25 * 60 * minute });
  Object.assign(sessionOf('asks', 'claude'), { asks: [{ ask: 1 }], seenAt: NOW - 25 * 60 * minute });
  forgetOldSessions();
  assert.deepEqual([...agentSessions.keys()], ['q', 'asks']);
});

test('an answer that comes in pieces is shown whole in the open conversation', () => {
  const { takeNews, V, A } = load({ agents: ['grok'] }), hear = text => takeNews({ agent: 'grok', session: 'g', entries: [{ kind: 'say_more', text }] });
  hear('The cart '); A.agentpick('g');
  assert.match(V['x-agentfull'](), /The cart/);
  hear('is fixed.');
  assert.match(V['x-agentfull'](), /The cart is fixed\./);
});

test('a conversation that ended and goes on keeps its folder and its name', () => {
  const { takeNews, sessionOf, agentSessions, heard } = load();
  takeNews({ agent: 'claude', session: 'c', first: true, entries: [{ kind: 'folder', path: 'D:/shop' }, { kind: 'title', text: 'Cart' }, user('fix it')] });
  heard.agent({ event: 'SessionEnd', agent: 'claude', session: 'c', project: 'shop' });
  assert.equal(agentSessions.size, 0);
  heard.agent({ event: 'UserPromptSubmit', agent: 'claude', session: 'c', project: 'shop' });
  const { folder, title, project, log } = sessionOf('c', 'claude');
  assert.deepEqual([folder, title, project, log.length], ['D:/shop', 'Cart', 'shop', 0]);
});

const codexAsks = { event: 'PermissionRequest', agent: 'codex', session: 's', project: 'shop', tool: 'Bash', detail: 'npm test', ask: 7, always: [], too_long: false };

test('a request of Codex joins the conversation already followed', () => {
  const { takeNews, heard, H, agentSessions } = load();
  takeNews({ agent: 'codex', session: 's', entries: [user('fix it'), working(true)] });
  heard.agent(codexAsks);
  assert.equal(agentSessions.size, 1);
  assert.match(H.claude(), /ask\.run Codex/);
  assert.doesNotMatch(H.claude(), /ask:7,always/);
});

test('when Codex is not followed its request goes to the terminal at once', () => {
  const { heard, asked, agentSessions } = load({ agents: ['copilot'] });
  heard.agent(codexAsks);
  assert.deepEqual({ ...asked.at(-1)[1] }, { id: 7, verdict: 'terminal' });
  assert.equal(agentSessions.size, 0);
});

test('answering Codex is offered once it is followed, and tells to trust the island there', async () => {
  const { A, S, H, T_ } = load(), asked = [];
  assert.doesNotMatch(load({ agents: ['copilot'] }).H.claude(), /codexhooks/);
  A.agentpage('agents');
  assert.match(H.claude(), /codex_hint.*aria-checked="false" data-do="codexhooks"/s);
  T_.core.invoke = async (command, given) => { asked.push([command, { ...given }]); return given.set };
  await A.codexhooks();
  assert.deepEqual(asked, [['agent_hooks', { agent: 'codex', set: true }]]);
  assert.match(H.claude(), /codex_trust.*aria-checked="true" data-do="codexhooks"/s);
  assert.equal(S.codexHooks, true);
});

test('a long step never makes the closed island wide', () => {
  // Inline, an element ignores the most it may measure.
  assert.match(readSource('agent-signs.css'), /\.words \.step\{display:block;max-width:\d+px\}/);
  assert.match(readSource('style.css'), /\.step\{[^}]*overflow:hidden;text-overflow:ellipsis/);
});

test('a step of an unknown tool shows its name in words, and not the code it was given', () => {
  const { doingNow } = load(), going = (tool, detail) => doingNow({ log: [{ kind: 'step', call: '1', tool, title: '', detail, state: 'run' }] });
  assert.equal(going('wrap_up', '{"ask":"Which one?","actions":[{"label":"This"}]}'), 'Wrap up');
  assert.equal(going('search_docs', 'streaming'), 'Search docs streaming');
});

test('what is read as the island opens counts from when it was written, and not from when it was read', () => {
  const moodAfter = minutes => { const { takeNews, sessionOf, moodBadge } = load(); takeNews({ agent: 'claude', session: 's', entries: [step('1', 'ls'), working(true)], first: true, quiet_ms: minutes * minute }); return moodBadge(sessionOf('s', 'claude')) };
  assert.match(moodAfter(2), /is-working/);
  assert.match(moodAfter(16), /is-silent.*ago 16/);
});
