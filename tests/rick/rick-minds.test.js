const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const found = [
  { id: 'claude', is_here: true, is_local: false, models: ['sonnet', 'haiku'] }, { id: 'copilot', is_here: true, is_local: false, models: ['a', 'b', 'c', 'd', 'e<'] },
  { id: 'codex', is_here: false, is_local: false, models: [] }, { id: 'ollama', is_here: true, is_local: true, models: [] }
];
async function load() {
  const cfg = { rick: { on: true, minds: [{ id: 'claude', on: true, model: 'haiku' }] } }, known = {
    A: {}, P: {}, cfg, BRAND_NAMES: { claude: 'Claude', copilot: 'Copilot', codex: 'Codex' }, saveRick: change => Object.assign(cfg.rick, change), store() {}, draw() {}, invoke: async () => found, I: String, brandLogo: String, oneDecimal: String,
    bt: act => `<button data-do="${act}">`, esc: text => text.replace(/</g, '&lt;'), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : '')
  };
  const loaded = loadScripts(['rick-minds.js'], known, ['findMinds', 'mindCard', 'mindsInUse']);
  await loaded.findMinds();
  return { ...known, ...loaded, card: id => loaded.mindCard(cfg.rick.minds.find(mind => mind.id === id)) };
}

test('an AI found later goes last and turned off, and what was chosen stays', async () => {
  const { cfg } = await load();
  assert.equal(cfg.rick.minds.map(({ id, on }) => `${id} ${on}`).join(), 'claude true,copilot false,codex false,ollama false');
  assert.equal(cfg.rick.minds[0].model, 'haiku');
});

test('what cannot be used cannot be turned on, and says why', async () => {
  const { card } = await load();
  assert.match(card('codex'), /rick\.not_here/);
  assert.match(card('codex'), / disabled/);
  assert.match(card('ollama'), /rick\.closed_ollama/);
});

test('the one made the main goes first', async () => {
  const { A, mindsInUse, card } = await load();
  A.mind('copilot');
  assert.match(card('copilot'), /rick\.reserve/);
  A.mindfirst('copilot');
  assert.equal(mindsInUse().map(({ id }) => id).join(), 'copilot,claude');
  assert.match(card('copilot'), /rick\.main/);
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
