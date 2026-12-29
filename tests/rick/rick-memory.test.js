const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ kept = [], learns = true, isSecret = false, past = [] } = {}) {
  let records = kept.map((memory, at) => ({ changedAt: at, ...memory })), clock = 100;
  const sent = [], said = [], events = {}, known = {
    collection: () => ({
      all: () => [...records], find: id => records.find(one => one.id === id),
      put: one => { records = [...records.filter(({ id }) => id !== one.id), { ...one, changedAt: clock++ }] },
      add: one => known.rickMemoriesPut({ id: 'new-memory-' + clock, ...one }), remove: id => { records = records.filter(one => one.id !== id) }
    }),
    rickMemoriesPut: one => { records = [...records, { ...one, changedAt: clock++ }] },
    ISLAND_ACTIONS: {}, P: {}, A: { confirm(what) { known.S.confirming = what } }, V: { set: () => '' }, S: { tab: 'set', sub: 'rickmemory', confirming: '' }, RICK_PARTS: {}, HOLDS_OPEN: [], cfg: { rick: { learns, keepsPast: true, pastDays: 30 } }, missing: () => () => '', goneText: () => 'gone', html: '', view: { querySelector: () => ({ blur() { known.blurs++ } }) }, blurs: 0, key: () => 'set', draw() {}, typeIn() {}, I: String, bt: act => `[${act}]`,
    tr: key => key, dropTalksHere() {}, esc: text => String(text).replace(/</g, '&lt;'), COMPUTER_ACTIONS: {}, foldRow: (name, title, summary, inside) => inside(), wokenAt: 9, choiceOf: (act, options) => options.map(([value]) => `[${act}:${value}]`).join(''), deleteButton: what => `[ask:${what}]`, flash() {}, locale: () => 'en', addDays: (time, days) => time + days * 86400000, localTime: time => new Date(time).toISOString().slice(0, 16), lookOf: ({ name, input }) => ({ what: name, detail: input.name }), rickTalk: { text: 'x' },
    invoke: async (command, given) => { if (command === 'rick_is_secret') return isSecret; sent.push([command, given]); if (command === 'rick_past') return past; if (command === 'rick_computer') return [['processor', 'Fast <8>']]; if (command === 'rick_hear_anew') return; if (given.ids) past = past.filter(({ id }) => !given.ids.includes(id)); else past = []; return true }, sayAtOnce: (text, say) => said.push(say), offerUndo: (tab, text, restore) => { known.undo = restore }, undoRow: () => '', saveRick: change => Object.assign(known.cfg.rick, change),
    partTitle: String, inCard: String, rowSaying: (...parts) => parts.join(' '), switchFor: act => `[${act}]`, isDeleting: what => known.S.confirming === 'delete-' + what, deleteRow: act => `[${act}]`, document: { addEventListener: (event, act) => { events[event] = act } }
  };
  const loaded = loadScripts(['rick-memory.js', 'rick-past.js', 'computer-facts.js', 'past-page.js', 'memory-page.js'], known, ['memoriesToTell', 'keepLearned', 'rememberAtOnce', 'memoryNamed']);
  return { ...known, ...loaded, known, said, sent, events, texts: () => records.map(({ text }) => text), records: () => records, page: () => known.RICK_PARTS.rickmemory.draw() };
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

const daysAgo = (days, user, more = {}) => ({ id: Date.now() - days * 86400000, at: new Date(Date.now() - days * 86400000).toISOString().slice(0, 16), user, done: [], you: 'ok', ...more });
async function talksOpen(past) {
  const page = load({ kept: [OLINDA], past });
  page.A.memoryside('talks'); page.RICK_PARTS.rickmemory.opens(); await tick();
  return page;
}
const tick = () => new Promise(setImmediate);

test('past conversations are folded by day, escaped, and one or a whole day can be deleted', async () => {
  const first = daysAgo(0, '<b>one'), { A, page, sent, S } = await talksOpen([first, daysAgo(0, 'two', { id: 5, you: '', done: ['timer.create {"name":"tea"}', 'file.read'] }), daysAgo(1, 'three')]);
  assert.match(page(), /rick\.past_today[^]*rick\.past_yesterday/);
  assert.doesNotMatch(page(), /one/);
  const day = first.at.slice(0, 10);
  A.pastday(day);
  assert.match(page(), /&lt;b>one[^]*two[^]*timer\.create · tea</);
  A.pastdrop('5'); await tick();
  assert.deepEqual([...sent.find(([command]) => command === 'rick_past_forget')[1].ids], [5]);
  assert.doesNotMatch(page(), /two/);
  S.confirming = 'delete-day-' + day;
  assert.match(page(), /\[pastdaydrop:/);
  A.pastdaydrop(day); await tick();
  assert.doesNotMatch(page(), /rick\.past_today/);
});

test('a shorter time that would delete something waits for a yes', async () => {
  const { A, page, cfg } = await talksOpen([daysAgo(20, 'old')]);
  A.pastfor('90'); assert.equal(cfg.rick.pastDays, 90);
  A.pastfor('7');
  assert.equal(cfg.rick.pastDays, 90);
  assert.match(page(), /\[pastshorter]/);
  A.confirm(''); assert.doesNotMatch(page(), /\[pastshorter]/);
  A.pastfor('7'); A.pastshorter();
  assert.equal(cfg.rick.pastDays, 7);
});

test('starting from zero takes the memories and every conversation, after a yes', async () => {
  const { A, S, page, texts, sent } = await talksOpen([daysAgo(1, 'a')]);
  assert.doesNotMatch(page(), /\[startover]/);
  S.confirming = 'delete-everything';
  assert.match(page(), /\[startover]/);
  A.startover(); await tick();
  assert.deepEqual(texts(), []);
  assert.equal(sent.find(([command]) => command === 'rick_past_forget')[1].ids, null);
});

test('this computer is told only when it is turned on, and all that goes is shown before', async () => {
  const { A, page, cfg, sent } = await talksOpen([]);
  A.memoryside('about');
  assert.ok(!cfg.rick.knowsPc);
  assert.match(page(), /rick\.pc_processor[^]*Fast &lt;8>/);
  A.rickpc();
  assert.ok(cfg.rick.knowsPc);
  assert.ok(sent.some(([command]) => command === 'rick_hear_anew'), 'the AI that is open does not know yet');
});

test('each way of deleting says what goes, and the memories only where there are some', async () => {
  const { page, A } = load({ kept: [OLINDA] });
  assert.match(page(), /forget_all_hint[^]*start_over_keeps/);
  A.memoryside('talks');
  assert.doesNotMatch(page(), /forget_all_hint/);
  assert.match(page(), /start_over_keeps/);
  assert.doesNotMatch(load().page(), /forget_all_hint/);
});
