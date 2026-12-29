const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load(accepts = true) {
  const sent = [], kept = new Set(), field = { value: '  sk-made-up-key  ', dataset: { text: 'rickkey', keyOf: 'openai' }, blur() {} };
  const known = {
    findings: { installer: true, github: true }, HOLDS_OPEN: [], WHEN_HELPED: [], listen() {}, HELPERS: Object.fromEntries(['claude', 'codex', 'copilot', 'github', 'grok', 'antigravity', 'ollama'].map(name => [name, { program: name + ' program', maker: name }])), fix: (act, name) => ({ act, name }), fixButton: ({ act, name }) => `<button data-do="${act}">${name}</button>`, 
    TAB_WIDTHS: {}, toggle: String, A: { sub() {} }, P: {}, SUB: {}, S: { sub: 'rickai' }, cfg: { rick: { on: true, minds: [{ id: 'openai', on: true, model: '', passed: true }] } }, BRAND_NAMES: {}, clips: [{ text: 'sk-made-up-key' }, { text: 'other' }], view: { querySelector: () => field }, document: { addEventListener() {} }, tr: key => key, I: String, esc: String, back: String, bt: String, oneDecimal: String, brandLogo: String,
    store() {}, draw() {}, flash() {}, saveRick: change => Object.assign(known.cfg.rick, change),
    invoke: async (command, given) => { sent.push([command, given]); if (command === 'rick_key') { if (!given.key) kept.delete(given.id); else if (accepts) kept.add(given.id); return accepts } if (command === 'rick_minds') return [{ id: 'openai', is_here: kept.has('openai'), is_local: false, is_proven: false, needs_key: true, models: ['auto'] }]; return command === 'rick_test' ? { took: 900, report: '' } : null }
  };
  return { ...known, sent, field, ...loadScripts(['rick-page.js', 'rick-minds.js', 'mind-setup.js', 'helper-steps.js', 'rick-keys.js'], known, ['findMinds', 'isMissingKey', 'keyRows', 'RICK_PARTS', 'mindTests', 'getClips: () => clips']) };
}

test('a key goes to Windows and leaves no trace on the page', async () => {
  const { A, RICK_PARTS, S, sent, field, findMinds, getClips, isMissingKey, keyRows } = load();
  await findMinds();
  assert.ok(isMissingKey('openai'));
  A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  assert.deepEqual({ ...sent.find(([command]) => command === 'rick_key')[1] }, { id: 'openai', key: 'sk-made-up-key' });
  assert.equal(field.value, '');
  assert.deepEqual(JSON.parse(JSON.stringify(getClips())), [{ text: 'other' }]);
  assert.doesNotMatch(keyRows() + RICK_PARTS.rickai.draw(), /made-up/);
  assert.deepEqual([S.sub, isMissingKey('openai'), sent.some(([command]) => command === 'rick_test')], ['rickai', false, true]);
});

test('what is not a key is refused, and one taken away has to pass the test again', async () => {
  const refused = load(false); await refused.findMinds();
  refused.A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  assert.match(refused.keyRows(), /rick\.key_odd/);
  const { A, cfg, S, keyRows, findMinds } = load(); await findMinds();
  A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  // Pasted again only by going to its site, so it asks first.
  assert.doesNotMatch(keyRows(), /keyforget/);
  S.confirming = 'delete-openai';
  assert.match(keyRows(), /keyforget:openai/);
  await A.keyforget('openai');
  assert.deepEqual([cfg.rick.minds[0].on, cfg.rick.minds[0].passed], [false, false]);
});

test('the island waits open while a key is being copied from its page', async () => {
  const { A, S, HOLDS_OPEN, findMinds } = load(), holds = () => HOLDS_OPEN.some(isFilling => isFilling());
  await findMinds();
  S.tab = 'set'; A.rickfold('keys');
  assert.equal(holds(), false);
  A.keypaste('openai');
  assert.equal(holds(), true);
  A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  assert.equal(holds(), false);
});

test('a key pasted in the introduction becomes the AI picked there', async () => {
  const { A, cfg, sent, findMinds } = load(), picked = [];
  await findMinds();
  cfg.welcome = { step: 'rick' }; A.welcomemind = id => { picked.push(id) };
  A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  assert.deepEqual(picked, ['openai']);
  assert.ok(!sent.some(([command]) => command === 'rick_test'), 'picking it is what tries it');
});

test('a key that was refused is not told to sign in', async () => {
  const { mindTests, cfg, RICK_PARTS, findMinds, A } = load();
  A.keysave('openai'); for (let i = 0; i < 6; i++) await tick();
  await findMinds(); cfg.rick.minds[0].on = true; mindTests.openai = { took: null, fail: 'signed_out', report: '' };
  assert.match(RICK_PARTS.rickai.draw(), /rick\.key_refused/);
});
