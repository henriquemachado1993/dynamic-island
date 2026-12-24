const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load() {
  let typed, n = 0; const left = {}, known = {
    P: {}, A: {}, RICK_PARTS: {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: act => `[${act}]`, partTitle: String, undoRow: () => '', inCard: String, rowSaying: String, switchFor: String, deleteRow: act => `[${act}]`,
    offerUndo: (tab, text, restore) => { known.restore = restore }, document: { addEventListener: (event, act) => { typed = act } }, view: { querySelector: () => left }, V: { x: () => 'drawn' }, key: () => 'x', html: '',
    collection() { const kept = new Map(); return { all: () => [...kept.values()], find: id => kept.get(id), put: record => { kept.set(record.id, record); return record }, add(record) { return this.put({ id: 'r' + ++n, ...record }) }, remove: id => kept.delete(id) } }
  };
  const loaded = loadScripts(['rick-instructions.js'], known, ['instructionsToTell', 'rickRoutines']);
  return { ...known, ...loaded, known, left, told: () => JSON.parse(JSON.stringify(loaded.instructionsToTell())), page: () => known.RICK_PARTS.rickrules.draw(), type: (text, value, part) => typed({ target: { dataset: { text, part }, value } }) };
}

test('what is written goes with the requests, and says whether it may leave this computer', () => {
  const { type, told, A, left, page } = load();
  assert.deepEqual(told(), { text: '', is_only_here: false, routines: [] });
  type('rickrules', 'be <brief>'); A.ruleshere();
  assert.deepEqual(told(), { text: 'be <brief>', is_only_here: true, routines: [] });
  assert.match(left.textContent, /10 2000/);
  assert.match(page(), /be &lt;brief>/);
});

test('a routine is told only when it is whole, and an empty one is not kept', () => {
  const { type, told, A, rickRoutines, page } = load();
  A.routinenew(); A.routineback();
  assert.equal(rickRoutines.all().length, 0);
  A.routinenew(); type('rickroutine', 'good morning', 'says');
  assert.deepEqual(told().routines, []);
  type('rickroutine', 'tell the weather', 'steps');
  assert.deepEqual(told().routines, [{ says: 'good morning', steps: 'tell the weather' }]);
  A.routineback();
  assert.match(page(), /good morning/);
});

test('a deleted routine comes back with undo', () => {
  const { type, A, rickRoutines, known } = load();
  A.routinenew(); type('rickroutine', 'x', 'name'); A.routineask(); A.routinedrop();
  assert.equal(rickRoutines.all().length, 0);
  known.restore();
  assert.equal(rickRoutines.all()[0].name, 'x');
});
