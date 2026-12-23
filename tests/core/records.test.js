const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load(saved = []) {
  const place = { saved, read: () => structuredClone(place.saved), write: (_, records) => { place.saved = structuredClone(records) } }, flashed = [];
  let clock = 1000;
  const known = { A: {}, load() {}, store() {}, tr: String, crypto: globalThis.crypto, Date: { now: () => clock }, console: { error() {} }, flash: kind => flashed.push(kind) };
  const { collection } = loadScripts(['records.js'], known, ['collection']);
  return { place, flashed, open: () => collection('notes', place), later: ms => { clock += ms } };
}
const DAY = 86400000;

test('records are kept, changed, and leave only a mark when deleted', () => {
  const { place, open, later } = load(), notes = open();
  const { id } = notes.add({ text: 'a' });
  later(5); notes.put({ ...notes.find(id), text: 'b' });
  assert.equal(open().find(id).text, 'b');
  later(5); notes.remove(id);
  assert.equal(open().all().length, 0);
  assert.deepEqual(place.saved, [{ id, deleted: true, changedAt: 1010 }]);
  later(200 * DAY);
  open().add({ text: 'c' });
  assert.equal(place.saved.length, 1);
});

test('another copy is merged by its newest version, deletions included', () => {
  const notes = load([{ id: '1', text: 'old', changedAt: 10 }, { id: '2', text: 'mine', changedAt: 30 }]).open();
  assert.equal(notes.merge([{ id: '1', text: 'new', changedAt: 20 }, { id: '2', text: 'theirs', changedAt: 20 }, { id: '3', text: 'other', changedAt: 5 }]), 2);
  assert.deepEqual([...notes.all()].map(({ text }) => text).sort(), ['mine', 'new', 'other']);
  notes.merge([{ id: '2', deleted: true, changedAt: 40 }]);
  assert.equal(notes.find('2'), undefined);
  assert.deepEqual([...notes.changedSince(20)].map(({ id }) => id), ['2']);
});

test('without room to save, what was typed stays in view and the user is told', () => {
  const { place, flashed, open } = load();
  place.write = () => { throw new Error('full') };
  const notes = open(); notes.add({ text: 'a' });
  assert.equal(notes.all()[0].text, 'a');
  assert.deepEqual(flashed, ['failed']);
});
