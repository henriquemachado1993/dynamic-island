const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ hidden = [], media = null, sum = null, question = '', read = null } = {}) {
  const done = [], notices = [], kept = [];
  const known = {
    told: [], tellOrder: (text, { name }) => known.told.push([text, name]),
    A: { tstop: id => done.push('stop ' + id), run: what => done.push(what), tab: tab => done.push('tab ' + tab), capture() {}, awake() {} }, N: {}, S: { exp: 'hub', note: null }, question, read, view: null,
    sys: { volume: 60, muted: true, media }, screens: [], watch: null, control: (order, value) => done.push([order, value].filter(part => part !== undefined).join(' ')), invoke() {}, tabOn: tab => !hidden.includes(tab),
    addTimer: (seconds, name) => { done.push(`timer ${seconds} ${name}`); return { id: 7 } }, span: seconds => seconds / 60 + ' min', notes: { add: note => { kept.push(note); return { id: 'n' } }, remove: () => kept.pop() },
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, draw() {}, next() { known.S.note = null }, flash: (kind, ms, data) => { known.S.note = { k: kind, data }; notices.push(data) },
    readQuestion: () => sum, emptyAskLine() { known.isEmptied = true }, decimalMark: () => ',', ownCoin: () => 'BRL', readCommand: () => known.read, rickReady: () => false
  };
  const loaded = loadScripts(['island-actions.js', 'command-line.js'], known, ['commandBox', 'doTyped', 'ISLAND_ACTIONS']);
  return { ...known, ...loaded, known, done, notices, kept };
}
const typed = (page, read) => { page.known.read = read; return page.commandBox('x') };

test('it shows what will happen, and does nothing before Enter', () => {
  const page = load(), box = typed(page, { name: 'timer.create', input: { seconds: 600, name: '<b>' }, fixed: 'timer' });
  assert.match(box, /&lt;b> · 10 min · rick\.understood timer/);
  assert.match(box, /data-do="docommand"/);
  assert.deepEqual(page.done, []);
});

test('what cannot be done says why and has no button', () => {
  assert.match(typed(load({ hidden: ['remind'] }), { name: 'reminder.create', input: {} }), /rick\.tab_off tab\.remind/);
  const silent = typed(load(), { name: 'music.next', input: {} });
  assert.match(silent, /rick\.no_music/);
  assert.doesNotMatch(silent, /docommand/);
  assert.match(typed(load(), { needs: 'timer' }), /rick\.needs_timer/);
});

test('a sum wins over a word that had to be fixed', () => {
  assert.equal(typed(load({ sum: { value: 1 } }), { name: 'volume.set', input: { percent: 3 }, fixed: 'volume' }), '');
});

test('Enter does it and offers to take it back, once', () => {
  const { doTyped, A, S, done, notices, known } = load({ question: 'timer 1', read: { name: 'timer.create', input: { seconds: 60, name: 'tea' } } });
  assert.equal(doTyped(), true);
  assert.deepEqual(done, ['timer 60 tea']);
  assert.deepEqual(known.told, [['timer 1', 'timer.create']], 'Rick knows of it');
  assert.equal(notices.length, 1);
  S.note = { k: 'commanded', data: notices[0] };
  A.undocommand();
  assert.deepEqual(done, ['timer 60 tea', 'stop 7']);
});

test('undo puts back what was there', () => {
  const { ISLAND_ACTIONS: actions, done, kept } = load();
  actions['timer.create'].run({ seconds: 60, name: 'a' })();
  actions['volume.set'].run({ percent: 20 })();
  assert.deepEqual(done, ['timer 60 a', 'stop 7', 'volume 20', 'volume 60', 'mute']);
  const undo = actions['note.create'].run({ text: 'idea' });
  assert.equal(kept[0].text, 'idea');
  undo();
  assert.deepEqual(kept, []);
});

test('asking for what already is changes nothing', () => {
  const { ISLAND_ACTIONS: actions, done } = load({ media: { playing: false } });
  assert.equal(actions['sound.mute'].run({ on: true }), null);
  assert.equal(actions['music.play'].run({ on: false }), null);
  assert.deepEqual(done, []);
});
