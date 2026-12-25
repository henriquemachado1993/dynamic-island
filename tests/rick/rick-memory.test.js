const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ kept = [], learns = true, isSecret = false } = {}) {
  let records = kept.map((memory, at) => ({ changedAt: at, ...memory })), clock = 100;
  const said = [], events = {}, known = {
    collection: () => ({
      all: () => [...records], find: id => records.find(one => one.id === id),
      put: one => { records = [...records.filter(({ id }) => id !== one.id), { ...one, changedAt: clock++ }] },
      add: one => known.rickMemoriesPut({ id: 'new-memory-' + clock, ...one }), remove: id => { records = records.filter(one => one.id !== id) }
    }),
    rickMemoriesPut: one => { records = [...records, { ...one, changedAt: clock++ }] },
    ISLAND_ACTIONS: {}, P: {}, A: {}, V: { set: () => '' }, S: { tab: 'set', sub: 'rickmemory', confirming: '' }, RICK_PARTS: {}, HOLDS_OPEN: [], cfg: { rick: { learns } }, missing: () => () => '', goneText: () => 'gone', html: '', view: { querySelector: () => ({ blur() { known.blurs++ } }) }, blurs: 0, key: () => 'set', draw() {}, typeIn() {}, I: String, bt: act => `[${act}]`,
    tr: key => key, esc: text => String(text).replace(/</g, '&lt;'), invoke: async () => isSecret, sayAtOnce: (text, say) => said.push(say), offerUndo: (tab, text, restore) => { known.undo = restore }, undoRow: () => '', saveRick: change => Object.assign(known.cfg.rick, change),
    partTitle: String, inCard: String, rowSaying: (...parts) => parts.join(' '), switchFor: act => `[${act}]`, isDeleting: what => known.S.confirming === 'delete-' + what, deleteRow: act => `[${act}]`, document: { addEventListener: (event, act) => { events[event] = act } }
  };
  const loaded = loadScripts(['rick-memory.js', 'memory-page.js'], known, ['memoriesToTell', 'keepLearned', 'rememberAtOnce', 'memoryNamed']);
  return { ...known, ...loaded, known, said, events, texts: () => records.map(({ text }) => text), records: () => records, page: () => known.RICK_PARTS.rickmemory.draw() };
}
const OLINDA = { id: '11111111-aaaa', text: 'Mora em Olinda', isAsked: false };

test('what he notices is kept in silence, corrects what changed and never comes twice', () => {
  const { keepLearned, texts, said } = load({ kept: [OLINDA] });
  keepLearned({ learned: [{ text: 'Mora em Recife', replaces: '11111111' }, { text: 'Gosta de chá', replaces: 'nobody' }] });
  keepLearned({ learned: [{ text: 'gosta de chá', replaces: '' }] });
  assert.deepEqual(texts(), ['Mora em Recife', 'Gosta de chá']);
  assert.deepEqual(said, []);
});

test('turned off, he keeps nothing by himself', () => {
  const { keepLearned, texts } = load({ learns: false });
  keepLearned({ learned: [{ text: 'Gosta de chá', replaces: '' }] });
  assert.deepEqual(texts(), []);
});

test('what a local AI heard stays on this computer, also when it corrects another', () => {
  const { keepLearned, records } = load({ kept: [OLINDA] });
  keepLearned({ learned: [{ text: 'Mora em Recife', replaces: '11111111' }, { text: 'Gosta de chá', replaces: '' }], is_only_here: true });
  assert.ok(records().every(({ isOnlyHere }) => isOnlyHere));
});

test('the AI is told short ids, the newest first, and those from before were asked for', () => {
  const { memoriesToTell, memoryNamed } = load({ kept: [{ id: '22222222-bbbb', text: 'old' }, OLINDA] });
  assert.deepEqual(memoriesToTell().map(({ id, is_asked }) => [id, is_asked]), [['11111111', false], ['22222222', true]]);
  assert.equal(memoryNamed({ id: '22222222' }).text, 'old');
  assert.equal(memoryNamed({ id: '' }), undefined);
});

test('asked to remember, he answers, and refuses a password', async () => {
  const plain = load(), secret = load({ isSecret: true });
  await plain.rememberAtOnce('lembra que eu gosto de chá', { text: 'eu gosto de chá' });
  assert.deepEqual([plain.texts(), plain.said], [['eu gosto de chá'], ['rick.will_remember']]);
  await secret.rememberAtOnce('lembra que a senha é x', { text: 'a senha é x' });
  assert.deepEqual([secret.texts(), secret.said], [[], ['rick.keeps_no_password']]);
});

test('a memory is corrected in its place, and one left empty goes back', () => {
  const { A, events, texts, page, known } = load({ kept: [OLINDA] });
  const write = value => events.input({ target: { dataset: { text: 'rickmemory' }, value } });
  A.memoryrewrite(OLINDA.id);
  assert.match(page(), /value="Mora em Olinda"/);
  write('Mora em <Recife'); A.memorywritten();
  assert.deepEqual(texts(), ['Mora em <Recife']);
  assert.match(page(), /Mora em &lt;Recife/);
  assert.ok(known.blurs, 'or the page would not be drawn again');
  A.memoryrewrite(OLINDA.id); write(' '); A.memorywritten();
  assert.deepEqual(texts(), ['Mora em <Recife']);
});

test('forgetting everything waits for a yes and can be taken back', () => {
  const { A, S, texts, page, known } = load({ kept: [OLINDA, { id: '2', text: 'b' }] });
  assert.doesNotMatch(page(), /\[forgetall]/);
  S.confirming = 'delete-memories';
  assert.match(page(), /\[forgetall]/);
  A.forgetall();
  assert.deepEqual(texts(), []);
  known.undo();
  assert.deepEqual(texts().sort(), ['Mora em Olinda', 'b']);
});
