const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadScripts } = require('../load-scripts.js');

const NOW = +new Date(2026, 11, 23, 15), soon = NOW + 3600000;
function load() {
  const kept = { reminders: new Map([['r1', { id: 'r1', title: 'pay', at: soon }]]), notes: new Map([['n1', { id: 'n1', text: 'the <b>idea</b>\nmore' }]]), rickmemory: new Map(), rickconnections: new Map() };
  const collection = name => ({ all: () => [...kept[name].values()], find: id => kept[name].get(id), remove: id => kept[name].delete(id), put: record => kept[name].set(record.id, record), add(record) { const added = { id: 'new', ...record }; kept[name].set('new', added); return added } });
  const sent = [], reminders = collection('reminders'), known = {
    Date: class extends Date { static now() { return NOW } }, A: {}, P: {}, SUB: {}, S: {}, sys: { mic_muted: false }, screens: [], watch: null, awake: false, timers: [], weather: null, radios: { wifi: true }, RADIO_LOOKS: { wifi: ['wifi', 'Wi-Fi'] },
    addDays: (date, days) => { const day = new Date(date); day.setDate(day.getDate() + days); return day }, collection, reminders, notes: collection('notes'), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), whenText: String, dueTime: ({ at }) => at, shownTime: ({ at }) => at, shownWhen: ({ at }) => String(at), isPending: () => true, tabOn: () => true, control() {}, settleNotices() {}, lookAtReminders() {},
    changeReminder: (id, change) => reminders.put({ ...reminders.find(id), ...change }), finishReminder: id => reminders.remove(id), newReminder: given => reminders.add(given), noteTitle: ({ text }) => text.split('\n')[0], noteLines: ({ text }) => text.split('\n'),
    plainWord: word => word.toLowerCase(), p2: n => String(n).padStart(2, '0'), lostWithout: () => 'no internet', switchRadio: async () => {}, console: { error() {} }, GIGABYTE: 1024 ** 3, mb: bytes => Math.round(bytes / 1048576) + ' MB', sizeText: String, THEMES: {}, mindName: String, rickTalk: { by: 'claude' }, sent, invoke: async (command, given) => { sent.push([command, given.number]); return true }
  };
  return { kept, sent, ...loadScripts(['island-actions.js', 'rick-actions.js', 'computer-actions.js', 'rick-looks.js', 'do-for-rick.js', 'rick-memory.js', 'rick-past.js', 'rick-connections.js', 'island-facts.js', 'rick-sights.js', 'rick-writes.js', 'rick-system.js'], known, ['ISLAND_ACTIONS', 'SETTING_SWITCHES', 'COMPUTER_ACTIONS', 'lookOf', 'computerAct', 'RICK_LOOKS', 'doForRick', 'checkForRick', 'nowForRick', 'memoriesToTell']) };
}

test('the page and Rust have the same actions, with the same permission', () => {
  const { ISLAND_ACTIONS, COMPUTER_ACTIONS, RICK_LOOKS } = load(), catalog = readFileSync(join(__dirname, '../../src-tauri/src/rick/catalog.rs'), 'utf8');
  const LEVELS = { See: 0, Do: 1, File: 2, Sensitive: 2, Power: 2, Delete: 3, Run: 3 };
  const inRust = Object.fromEntries([...catalog.matchAll(/^ {4}(?:action|names|texts)\("([\w.]+)", Kind::(\w+)/gm)].map(([, name, kind]) => [name, LEVELS[kind]]));
  const inPage = Object.fromEntries([...Object.keys(RICK_LOOKS).map(name => [name, 0]), ...Object.entries({ ...ISLAND_ACTIONS, ...COMPUTER_ACTIONS }).map(([name, { level }]) => [name, level])]);
  assert.ok(Object.keys(inRust).length > 40);
  assert.deepEqual(Object.fromEntries(Object.entries(inPage).sort()), Object.fromEntries(Object.entries(inRust).sort()));
});

test('the themes and the agents Rick may name are the ones of the island', () => {
  const catalog = readFileSync(join(__dirname, '../../src-tauri/src/rick/catalog.rs'), 'utf8'), named = name => JSON.parse(catalog.match(new RegExp(`const ${name}: [^=]*= &(\\[.*?\\]);`))[1]);
  const { THEMES, FILE_AGENTS } = loadScripts(['color-math.js', 'themes.js', 'agent-follow.js'], { matchMedia: () => ({ addEventListener() {} }), A: {}, P: {}, listen() {}, invoke: async () => null, cfg: {} }, ['THEMES', 'FILE_AGENTS']), { NOTICES } = loadScripts(['settings.js'], { A: {}, P: {}, cfg: {} }, ['NOTICES']), { SETTING_SWITCHES } = load();
  assert.deepEqual(named('THEMES'), Object.keys(THEMES)); assert.deepEqual(named('AGENTS').sort(), ['claude', ...FILE_AGENTS].sort());
  assert.deepEqual(named('SETTINGS').sort(), [...Object.keys(SETTING_SWITCHES), ...NOTICES].sort());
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
  assert.deepEqual(JSON.parse(JSON.stringify(await doForRick({ name: 'notes.search', input: { words: 'IDEA more' } }, []))), { result: [{ id: 'n1', text: 'the <b>idea</b>\nmore', is_pinned: false }] });
  assert.equal((await doForRick({ name: 'notes.search', input: { words: 'other' } }, [])).result.length, 0);
});

test('a memory says whether it may leave this computer, and keeping one leaves no line on the screen', async () => {
  const { doForRick, memoriesToTell, kept } = load(), acts = [];
  await doForRick({ name: 'memory.keep', input: { text: 'likes tea' } }, acts);
  assert.deepEqual(JSON.parse(JSON.stringify(memoriesToTell())), [{ id: 'new', text: 'likes tea', is_only_here: false, is_asked: true }]);
  assert.deepEqual([acts, kept.rickmemory.size], [[], 1]);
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

const file = { name: '<a>.pdf', folder: 'Downloads', is_folder: false, files: 1, bytes: 2048, is_counted: true }, folder = { name: 'trip', folder: 'Documents', is_folder: true, files: 12, bytes: 5 * 1048576, is_counted: true };
test('each file to be deleted or moved has a line with its folder and size', () => {
  const { lookOf } = load(), rows = facts => JSON.parse(JSON.stringify(lookOf({ name: 'file.delete', input: { paths: [] }, facts }).rows));
  assert.deepEqual(rows({ items: [file, folder] }), [['<a>.pdf', 'rick.folder_downloads · 2 KB', 'file'], ['trip', 'rick.folder_documents · rick.files_inside 12 · 5 MB', 'folder']]);
  assert.equal(lookOf({ name: 'file.move', input: {}, facts: { items: [file, folder], to: 'Documents/new', is_new: true } }).detail, 'rick.to_new rick.folder_documents/new');
});

test('reading a file says where its text goes, and a site shows its whole address', () => {
  const { lookOf } = load();
  assert.match(lookOf({ name: 'file.read', input: {}, facts: { items: [file] } }).detail, /rick\.text_goes claude/);
  assert.equal(lookOf({ name: 'site.open', input: {}, facts: { address: 'https://a.com/?q=1' } }).detail, 'https://a.com/?q=1');
});

test('every action of the computer can be shown', () => {
  const { COMPUTER_ACTIONS, lookOf } = load(), facts = { items: [file], to: 'Documents', name: 'Word', windows: 2, address: 'https://a.com', connection: 'Bank', tool: 'x', title: '', parts: [], does: 'see', rows: [] };
  for (const [name, { level }] of Object.entries(COMPUTER_ACTIONS)) {
    if (!level) continue;
    const { icon, what } = lookOf({ name, input: { text: 'x' }, facts });
    assert.ok(icon && what, name);
  }
});

test('what was done to the computer is undone in Rust', async () => {
  const { computerAct, sent } = load(), told = { name: 'file.delete', input: {}, facts: { items: [file] } };
  assert.equal(await computerAct({ ...told, undo: 7 }).undo(), true);
  assert.deepEqual(sent, [['rick_undo', 7]]);
  assert.equal(computerAct({ ...told, undo: null }).undo, null);
});

test('a file to be made is asked with its whole text, and afterwards shows only its size', () => {
  const { lookOf, computerAct } = load(), text = '<h1>oi</h1>'.repeat(300);
  const told = { name: 'file.create', input: { path: 'Desktop/a.html', text }, facts: { to: 'Desktop/a.html', bytes: 3300 } };
  assert.deepEqual([lookOf(told).whole[0].text, lookOf(told).detail], [text, '3 KB']);
  assert.equal(computerAct(told).detail, '3 KB');
  assert.equal(lookOf({ name: 'folder.create', input: {}, facts: { to: 'Desktop/a' } }).whole.length, 0);
});

test('a change shows what goes and what comes, and a script shows what Rust read in the file', () => {
  const { lookOf } = load(), items = [{ name: 'a.ps1', folder: 'Desktop' }];
  const texts = told => lookOf(told).whole.map(({ text }) => text);
  assert.deepEqual([...texts({ name: 'file.change', input: { path: 'x', old: 'red', new: 'blue' }, facts: { items } })], ['red', 'blue']);
  assert.deepEqual([...texts({ name: 'file.change', input: { path: 'x', old: 'red', new: '' }, facts: { items } })], ['red', 'rick.change_nothing']);
  assert.deepEqual([...texts({ name: 'script.run', input: { path: 'x', text: 'harmless' }, facts: { items, text: 'del *' } })], ['del *']);
});
