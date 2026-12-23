const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const agentSessions = new Map();
const { askCard, editLines } = loadScripts(['agent-panel.js', 'agent-ask.js'], {
  agentSessions,
  A: {}, N: {}, P: {}, V: {}, S: {}, summary: {}, listen() {}, invoke() {}, I: String, BRAND_NAMES: { claude: 'Claude', codex: 'Codex' },
  tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;')
}, ['askCard', 'editLines']);
const ask = more => ({ ask: 1, agent: 'claude', tool: 'Bash', project: 'shop', detail: 'ls', always: ['Bash(npm run *)'], too_long: false, ...more });

test('what a command asks for besides itself is told before approving', () => {
  assert.doesNotMatch(askCard(ask()), /warned/);
  const card = askCard(ask({ extras: [['dangerouslyDisableSandbox', 'true'], ['other', '<b>']] }));
  assert.match(card, /warned">ask\.no_sandbox</);
  assert.match(card, /warned">other: &lt;b></);
});

test('always allow tells what it would save, and is not offered without it', () => {
  assert.match(askCard(ask({ always: ['Bash(npm run *)', '<x>'] })), /ask:1,always.*agent\.always_saves Bash\(npm run \*\), &lt;x></s);
  for (const more of [{ always: [] }, { too_long: true }]) assert.doesNotMatch(askCard(ask(more)), /always/);
});

const fileAsk = (tool, input) => ask({ tool, detail: JSON.stringify(input, null, 2), always: [] });

test('a change of a file shows the file and its lines, and nothing it asks for is left out', () => {
  const card = askCard(fileAsk('Edit', { file_path: 'D:\\shop\\cart.js', old_string: 'a\n<old>\nz', new_string: 'a\nnew\nz', replace_all: true, strange: { x: 1 } }));
  assert.match(card, /ask-file">D:\\shop\\cart\.js</);
  assert.match(card, /<span class=""> a<\/span><span class="minus">-&lt;old><\/span><span class="plus">\+new<\/span><span class=""> z</);
  assert.match(card, /replace all<\/small><span>true/);
  assert.match(card, /strange<\/small><span>\{/);
  assert.doesNotMatch(askCard(fileAsk('Edit', { file_path: 'a', old_string: 'x', new_string: 'y', replace_all: false })), /replace all/);
  assert.match(askCard(fileAsk('Write', { file_path: 'a.js', content: 'one\ntwo' })), /plus">\+one<.*plus">\+two</);
});

test('the lines around a change are only marked when they change', () => {
  assert.deepEqual([...editLines('a\nb\nc', 'a\nc')], [' a', '-b', ' c']);
  assert.deepEqual([...editLines('x', 'x\nx')], [' x', '+x']);
  assert.deepEqual([...editLines('', 'new')], ['+new']);
  assert.deepEqual([...editLines('gone', '')], ['-gone']);
});

test('any other tool is called by its name, with a line for each thing it is given', () => {
  const card = askCard(fileAsk('mcp__claude_ai_Gmail__send_message', { to: 'ana@example.com', body: '<b>Hi' }));
  assert.match(card, /ask\.other Claude Gmail: send message/);
  assert.match(card, /to<\/small><span>ana@example\.com.*body<\/small><span>&lt;b>Hi/s);
});

test('a command is shown as it came, even one that looks like something else', () => {
  assert.match(askCard(ask({ detail: '{"file_path":"a"}' })), /<pre>\{"file_path":"a"\}<\/pre>/);
  assert.match(askCard(ask({ tool: 'Write', detail: '{"file_path":"a","cont', too_long: true })), /<pre>\{"file_path":"a","cont\n\.\.\.<\/pre>/);
});

test('with others waiting it says which one this is', () => {
  assert.doesNotMatch(askCard(ask()), /ask-place/);
  agentSessions.set('b', { asks: [{ ask: 4 }] }).set('a', { asks: [{ ask: 1 }] });
  assert.match(askCard(ask()), /some_notices 1 2/);
  assert.match(askCard(ask({ ask: 4 })), /some_notices 2 2/);
  agentSessions.clear();
});

test('Codex is called by its name, and its patch keeps the marks it comes with', () => {
  const card = askCard({ ...fileAsk('apply_patch', { command: '*** Update File: a.js\n@@\n-<old>\n+new', other: 'x' }), agent: 'codex' });
  assert.match(card, /ask\.edit Codex/);
  assert.match(card, /\*\*\* Update File: a\.js.*minus">-&lt;old><.*plus">\+new<.*other<\/small><span>x/s);
});
