const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadScripts } = require('../load-scripts.js');

const NOW = +new Date(2026, 11, 23, 15), soon = NOW + 3600000;
function load() {
  const kept = { reminders: new Map([['r1', { id: 'r1', title: 'pay', at: soon }]]), notes: new Map([['n1', { id: 'n1', text: 'the <b>idea</b>\nmore' }]]), rickmemory: new Map() };
  const collection = name => ({ all: () => [...kept[name].values()], find: id => kept[name].get(id), remove: id => kept[name].delete(id), put: record => kept[name].set(record.id, record), add(record) { const added = { id: 'new', ...record }; kept[name].set('new', added); return added } });
  const reminders = collection('reminders'), known = {
    Date: class extends Date { static now() { return NOW } }, A: {}, P: {}, SUB: {}, S: {}, sys: { mic_muted: false }, screens: [], watch: null, awake: false, timers: [], weather: null, radios: { wifi: true }, RADIO_LOOKS: { wifi: ['wifi', 'Wi-Fi'] },
    addDays: (date, days) => { const day = new Date(date); day.setDate(day.getDate() + days); return day }, collection, reminders, notes: collection('notes'), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), whenText: String, dueTime: ({ at }) => at, isPending: () => true, tabOn: () => true, control() {}, settleNotices() {}, lookAtReminders() {},
    changeReminder: (id, change) => reminders.put({ ...reminders.find(id), ...change }), finishReminder: id => reminders.remove(id), newReminder: given => reminders.add(given), noteTitle: ({ text }) => text.split('\n')[0], noteLines: ({ text }) => text.split('\n'),
    plainWord: word => word.toLowerCase(), p2: n => String(n).padStart(2, '0'), lostWithout: () => 'no internet', switchRadio: async () => {}, console: { error() {} }
  };
  return { kept, ...loadScripts(['island-actions.js', 'rick-actions.js', 'rick-looks.js', 'do-for-rick.js', 'rick-memory.js'], known, ['ISLAND_ACTIONS', 'RICK_LOOKS', 'doForRick', 'checkForRick', 'nowForRick', 'memoriesToTell']) };
}

test('the page and Rust have the same actions, with the same permission', () => {
  const { ISLAND_ACTIONS, RICK_LOOKS } = load(), catalog = readFileSync(join(__dirname, '../../src-tauri/src/rick/catalog.rs'), 'utf8');
  const LEVELS = { See: 0, Do: 1, Sensitive: 2, Delete: 3 };
  const inRust = Object.fromEntries([...catalog.matchAll(/^ {4}(action|outside)\("([\w.]+)", (?:Kind::(\w+))?/gm)].map(([, form, name, kind]) => [name, form === 'outside' ? 0 : LEVELS[kind]]));
  const inPage = Object.fromEntries([...Object.keys(RICK_LOOKS).map(name => [name, 0]), ...Object.entries(ISLAND_ACTIONS).map(([name, { level }]) => [name, level])]);
  assert.ok(Object.keys(inRust).length > 20);
  assert.deepEqual(Object.fromEntries(Object.entries(inPage).sort()), Object.fromEntries(Object.entries(inRust).sort()));
});

test('what is deleted comes back with undo', async () => {
  const { doForRick, kept } = load();
  for (const [name, id, place] of [['reminder.delete', 'r1', 'reminders'], ['note.delete', 'n1', 'notes']]) {
    const acts = [], before = kept[place].get(id);
    assert.deepEqual({ ...await doForRick({ name, input: { id } }, acts) }, { result: 'done' });
    assert.equal(kept[place].has(id), false);
    acts[0].undo();
    assert.equal(kept[place].get(id), before);
  }
});

test('an id that does not exist does nothing and says so', async () => {
  const { doForRick, kept } = load(), acts = [];
  assert.match((await doForRick({ name: 'note.delete', input: { id: 'made up' } }, acts)).error, /no such id/);
  assert.deepEqual([acts.length, kept.notes.size], [0, 1]);
});

test('a time that has passed goes back to the AI to be corrected', async () => {
  const { doForRick } = load(), make = input => doForRick({ name: 'reminder.create', input }, []);
  assert.match((await make({ title: 'a', when: '2026-12-23T09:00' })).error, /now is 2026-12-23T15:00/);
  assert.match((await make({ title: 'a', repeat: 'daily' })).error, /needs a time/);
  assert.equal((await make({ title: 'a', when: '2026-12-24T09:00' })).result, 'done');
});

test('what he looks at brings only what was asked for', async () => {
  const { doForRick } = load();
  assert.deepEqual(JSON.parse(JSON.stringify(await doForRick({ name: 'notes.search', input: { words: 'IDEA more' } }, []))), { result: [{ id: 'n1', text: 'the <b>idea</b>\nmore' }] });
  assert.equal((await doForRick({ name: 'notes.search', input: { words: 'other' } }, [])).result.length, 0);
});

test('a memory says whether it may leave this computer', async () => {
  const { doForRick, memoriesToTell, kept } = load(), acts = [];
  await doForRick({ name: 'memory.keep', input: { text: 'likes tea' } }, acts);
  assert.deepEqual(JSON.parse(JSON.stringify(memoriesToTell())), [{ id: 'new', text: 'likes tea', is_only_here: false }]);
  acts[0].undo();
  assert.equal(kept.rickmemory.size, 0);
});

test('a made up id or a past time is told before the user is asked', () => {
  const { checkForRick } = load();
  assert.match(checkForRick({ name: 'note.delete', input: { id: 'made up' } }), /no such id/);
  assert.match(checkForRick({ name: 'reminder.create', input: { title: 'a', when: '2026-12-22T09:00' } }), /has passed/);
  assert.equal(checkForRick({ name: 'note.delete', input: { id: 'n1' } }), '');
  assert.equal(checkForRick({ name: 'notes.search', input: { words: 'x' } }), '');
});

test('the days ahead go with the time', () => {
  assert.match(load().nowForRick(), /^2026-12-23T15:00, Wednesday\. Next days: Thursday 2026-12-24, .*Wednesday 2026-12-30$/);
});
