const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

const { askCard } = loadScripts(['agents.js'], {
  A: {}, N: {}, P: {}, V: {}, S: {}, summary: {}, listen() {}, invoke() {}, stepKind: () => 'run', I: String, BRAND_NAMES: { claude: 'Claude' },
  tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;')
}, ['askCard']);
const ask = more => ({ ask: 1, tool: 'Bash', project: 'shop', detail: 'ls', can_always: true, too_long: false, ...more });

test('what a command asks for besides itself is told before approving', () => {
  assert.doesNotMatch(askCard(ask()), /warned/);
  const card = askCard(ask({ extras: [['dangerouslyDisableSandbox', 'true'], ['other', '<b>']] }));
  assert.match(card, /warned">ask\.no_sandbox</);
  assert.match(card, /warned">other: &lt;b></);
});
