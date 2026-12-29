const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const found = [
  { id: 'claude', is_here: true, is_local: false, models: ['sonnet', 'haiku'] }, { id: 'copilot', is_here: true, is_local: false, models: ['a', 'b', 'c', 'd', 'e<'] },
  { id: 'codex', is_here: false, is_local: false, models: [] }, { id: 'ollama', is_here: true, is_local: true, models: [] }, { id: 'grok', is_here: true, is_local: false, is_proven: false, models: ['auto'] }
];
const PLAN = { model: 'qwen3:4b', megabytes: 2500, is_slow_here: true };
async function load(trial) {
  const cfg = { rick: { leaves: false, on: true, minds: [{ id: 'claude', on: true, model: 'haiku' }] } }, known = {
    HOLDS_OPEN: [],
    SUB: {}, TAB_WIDTHS: {}, findings: { installer: true, github: true }, S: {}, WHEN_HELPED: [], listen() {}, HELPERS: Object.fromEntries(['claude', 'codex', 'copilot', 'github', 'grok', 'antigravity', 'ollama'].map(name => [name, { program: name + ' program', maker: name }])), fix: (act, name) => ({ act, name }), fixButton: ({ act, name }) => `<button data-do="${act}">${name}</button>`, 
    A: { sub() {} }, P: {}, cfg, BRAND_NAMES: { claude: 'Claude', copilot: 'Copilot', codex: 'Codex' }, saveRick: change => Object.assign(cfg.rick, change), store() {}, draw() {}, copied: [], flash() {}, invoke: async (command, given) => command === 'rick_test' ? trial : command === 'copy_text' ? known.copied.push(given.text) : command === 'rick_ollama_plan' ? PLAN : found, I: String, brandLogo: String, oneDecimal: String,
    document: { addEventListener() {} }, clips: [], toggle: (name, on, act) => `[${act}]`, bt: act => `<button data-do="${act}">`, esc: text => text.replace(/</g, '&lt;'), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : '')
  };
  const loaded = loadScripts(['rick-page.js', 'rick-minds.js', 'mind-setup.js', 'helper-steps.js', 'rick-keys.js'], known, ['findMinds', 'mindRows', 'mindsInUse', 'RICK_PARTS']);
  await loaded.findMinds();
  return { ...known, ...loaded, card: id => loaded.mindRows(cfg.rick.minds.find(mind => mind.id === id)) };
}

test('an AI found later goes last and turned off, and what was chosen stays', async () => {
  const { cfg } = await load();
  assert.equal(cfg.rick.minds.map(({ id, on }) => `${id} ${on}`).join(), 'claude true,copilot false,codex false,ollama false,grok false');
  assert.equal(cfg.rick.minds[0].model, 'haiku');
});

test('what cannot be used cannot be turned on, and says why', async () => {
  const { card } = await load();
  assert.match(card('codex'), /check\.not_installed codex program/);
  assert.match(card('ollama'), /rick\.model_missing/);
  for (const id of ['codex', 'ollama']) assert.doesNotMatch(card(id), /role="switch"/, id);
});

test('the one made the main goes first', async () => {
  const { A, mindsInUse, card } = await load();
  A.mind('copilot');
  assert.match(card('copilot'), /rick\.reserve/);
  A.mindfirst('copilot');
  assert.equal(mindsInUse().map(({ id }) => id).join(), 'copilot,claude');
  assert.match(card('copilot'), /rick\.main/);
});

test('one in use says whether it runs here or on the internet, whatever its place', async () => {
  const { A, card } = await load();
  assert.match(card('claude'), /rick\.main · rick\.runs_online/);
  A.mind('copilot');
  assert.match(card('copilot'), /rick\.reserve · rick\.runs_online/);
  const ollama = found.find(({ id }) => id === 'ollama');
  ollama.models = ['qwen3:8b']; A.mind('ollama');
  assert.match(card('ollama'), /rick\.reserve · rick\.runs_here/);
  ollama.models = [];
});

test('a long list of models waits behind the one in use', async () => {
  const { A, card } = await load();
  A.mind('copilot');
  assert.doesNotMatch(card('copilot'), /mindmodel:/);
  A.mindmodels('copilot');
  assert.match(card('copilot'), /e&lt;/);
  A.mindmodel('copilot,5');
  assert.match(card('copilot'), /rick\.model e&lt;/);
  assert.doesNotMatch(card('copilot'), /mindmodel:/);
  assert.match(card('claude'), /mindmodel:claude,2" aria-pressed="true"/);
});

test('one nobody tried is turned on only after passing its test here', async () => {
  const { A, card } = await load({ took: 0, fail: null, report: 'ok' });
  assert.match(card('grok'), /rick\.test_first/);
  assert.match(card('grok'), /data-do="mind:grok"[^>]* disabled/);
  await A.mindtest('grok');
  assert.match(card('grok'), /rick\.took/);
  assert.doesNotMatch(card('grok'), /data-do="mind:grok"[^>]* disabled/);
});

test('a test that failed keeps it off, and its result can be copied', async () => {
  const { A, card, copied } = await load({ took: null, fail: 'meddled', report: 'Rick test: failed' });
  await A.mindtest('grok');
  assert.match(card('grok'), /rick\.fail_meddled/);
  assert.match(card('grok'), /data-do="mind:grok"[^>]* disabled/);
  A.mindcopy('grok');
  assert.equal(copied.join(), 'Rick test: failed');
});

test('what is missing has one button for the next step, after its terms', async () => {
  const { card, S, findings } = await load();
  assert.match(card('codex'), /confirm:install-codex/);
  assert.doesNotMatch(card('codex'), /"install:codex"/);
  S.confirming = 'install-codex';
  assert.match(card('codex'), /check\.install_terms codex program[\s\S]*"install:codex"/);
  S.confirming = 'install-model';
  assert.match(card('ollama'), /rick\.model_terms qwen3:4b[\s\S]*rick\.model_slow[\s\S]*"modelget"/);
  // Rick finds the sign-in of Copilot in the GitHub CLI.
  findings.github = false;
  assert.match(card('copilot'), /check\.not_installed github program/);
});

test('without the installer of Windows, or when it failed, there is the official page', async () => {
  const { card, S, findings } = await load();
  S.installsFailed = ['codex'];
  assert.match(card('codex'), /helperpage:codex/);
  S.installsFailed = []; findings.installer = false;
  assert.match(card('codex'), /check\.no_installer[\s\S]*helperpage:codex/);
});

test('one that is signed out offers to sign in, and is tried again after it', async () => {
  const { A, S, card, WHEN_HELPED } = await load({ fail: 'signed_out', report: '' });
  S.sub = 'rickai';
  await A.mindtest('claude');
  assert.match(card('claude'), /signin:claude/);
  await WHEN_HELPED[0]('claude', 'signing_in', true); await new Promise(setImmediate);
  assert.match(card('claude'), /signin:claude/);
});

test('the ones turned off wait folded, and are all in sight while none is chosen', async () => {
  const { A, RICK_PARTS } = await load(), page = () => RICK_PARTS.rickai.draw();
  assert.match(page(), /mind:claude/);
  assert.doesNotMatch(page(), /mind:copilot/);
  A.rickfold('others');
  assert.match(page(), /mind:copilot/);
  A.rickfold('others'); A.mind('claude');
  assert.match(page(), /mind:copilot/);
  assert.equal(RICK_PARTS.rickai.isMissing(), true);
});

test('one turned on that left the computer is not ready', async () => {
  const { A, RICK_PARTS } = await load();
  assert.equal(RICK_PARTS.rickai.isMissing(), false);
  A.mind('codex'); A.mind('claude');
  assert.equal(RICK_PARTS.rickai.isMissing(), true);
});

test('the internet is offered as a way out only when the main one is local', async () => {
  const { A, RICK_PARTS } = await load(), page = () => RICK_PARTS.rickai.draw();
  A.mind('ollama');
  assert.doesNotMatch(page(), /\[rickleaves\]/);
  A.mindfirst('ollama');
  assert.match(page(), /\[rickleaves\]/);
});

test('out of the page of the AIs, only one in use is tried again after signing in', async () => {
  const { S, cfg, card, WHEN_HELPED } = await load({ fail: 'signed_out', report: '' }), signIn = async helper => { await WHEN_HELPED[0](helper, 'signing_in', true); await new Promise(setImmediate) };
  await signIn('claude');
  assert.doesNotMatch(card('claude'), /signin:claude/);
  cfg.welcome = { step: 'rick' };
  await signIn('github');
  assert.doesNotMatch(card('copilot'), /signin:github/, 'it is not in use, so nothing is spent');
  await signIn('claude');
  assert.match(card('claude'), /signin:claude/);
});
