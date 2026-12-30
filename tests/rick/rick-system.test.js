const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const plain = value => JSON.parse(JSON.stringify(value)), MB = 1048576, GB = 1024 * MB;
const NOW = +new Date(2026, 11, 23, 15);
/* the island with the system tab closed; `clock` runs at once, and what is asked for arrives as Windows would tell it */
function load({ exp = null, timers = [], drives = [], plan = 'balanced', cfg = {} } = {}) {
  const heard = {}, sent = [], watched = [], clock = { now: NOW };
  const kept = { notes: new Map([['n1', { id: 'n1', text: 'milk\nbread\nmilk', pinned: false, writtenAt: 1 }]]), reminders: new Map([['r1', { id: 'r1', title: 'pay', at: NOW + 1000, doneAt: 5 }]]) };
  const store = name => ({ all: () => [...kept[name].values()], find: id => kept[name].get(id), put: record => kept[name].set(record.id, record), remove: id => kept[name].delete(id) });
  const news = {
    ports_watch: ({ wanted }) => wanted && heard.ports([{ port: 3000, process: 7, name: 'node', project: 'shop', kind: '', can_stop: true }]),
    footprint_watch: ({ wanted }) => wanted && [null, 1.5].forEach(cpu => heard.footprint({ total: 32 * GB, used: 9 * GB, card_memory: 0, parts: [{ role: 'screen', name: '', memory: 100 * MB, cpu }, { role: 'hearing', name: '', memory: 50 * MB, cpu }] })),
    use_sound_output: ({ id }) => { answers.sound_outputs = answers.sound_outputs.map(output => ({ ...output, current: output.id === id })) },
    power_plans: () => heard.power({ plan, available: ['balanced', 'high'], removable: false })
  };
  const answers = { sound_outputs: [{ id: 'a', name: 'Speakers (Realtek)', kind: 'speakers', current: true }, { id: 'b', name: 'Headset (AirPods)', kind: 'headphones', current: false }], use_sound_output: true, footprint_disk: 700 * MB, stop_port: true, eject: 'done', radios: { wifi: true, network: 'Home' } };
  const known = {
    Date: class extends Date { static now() { return clock.now } }, setTimeout: (act, ms) => { clock.now += ms; Promise.resolve().then(act); return 0 }, clearTimeout() {}, setInterval() {}, performance: { now: () => clock.now },
    cfg: { hidden: [], ping: false, power: false, gamemode: true, playbreak: '0', sound: true, off: [], quiet: { on: false, from: 22, to: 7 }, rick: { on: true }, poweraway: '10', ...cfg }, S: { exp }, sys: { cpu: 12, ram: 40, volume: 30, apps: [{ name: 'Spotify', volume: 80, muted: false }, { name: 'Discord', volume: 50, muted: true }], bluetooth: [{ name: 'Mouse', battery: 60 }], net_down: 0, net_up: 0 },
    P: {}, A: { set(choice) { const [key, value] = choice.split('='); known.cfg[key] = value }, sub() {}, unfinish(id) { kept.reminders.get(id).doneAt = null } }, SUB: {}, H: {}, N: {}, V: {}, bars: {}, values: {}, ranges: {}, rings: {}, summary: {}, RANK: {}, TAB_SHOWN: {}, PAGE_INSIDE: {}, LEAVE_PAGE: {}, SWITCHED: {}, EACH_COUNTS: new Set(), TABS: [], waiting: [], isl: { querySelector: () => null }, bub: {},
    document: { addEventListener() {} }, localStorage: {}, load: (name, usual) => name === 'timers' ? timers : usual, store() {}, draw() {}, flash() {}, next() {}, allowed: () => false, apply() {}, esc: String, I: String, bt: String, seg: String, line: String, toggle: String, intoRow: String,
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), oneDecimal: n => n.toFixed(1), label: String, lowerFirst: String, speed: n => n + ' B/s', p2: n => String(n).padStart(2, '0'), fmt: String, locale: () => 'en', languageInUse: () => 'en', codes: () => true, tabOn: tab => !known.cfg.hidden.includes(tab), whenText: String, dueTime: ({ at, putOff }) => putOff ?? at, shownTime: ({ at, putOff }) => putOff ?? at, isPending: ({ doneAt }) => !doneAt,
    plainWord: word => word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), collection: () => ({ all: () => [] }), notes: store('notes'), reminders: store('reminders'), noteTitle: ({ text }) => text.split('\n')[0], noteLines: ({ text }) => text.split('\n'), settleNotices() {}, lookAtReminders() {}, putOffUntil: (id, putOff) => kept.reminders.set(id, { ...kept.reminders.get(id), putOff }), changeReminder() {},
    isSeen: () => true, screens: [], awake: false, weather: null, watchDrives() {}, themeInUse: () => 'dark', mindName: String, HUNCH_NAMES: { gemma: 'EmbeddingGemma' }, rickEars: null, sayAloud() {}, listen: (event, act) => { const before = heard[event]; heard[event] = news => { before?.(news); act(news) } }, control: (what, value) => sent.push([what, value]),
    invoke: async (command, given) => { sent.push([command, given]); if (command === 'watching') watched.push(plain(given)); news[command]?.(given); return answers[command] }
  };
  const loaded = loadScripts(['island-area.js', 'timers.js', 'settings.js', 'switches.js', 'bluetooth.js', 'hardware.js', 'sound-output.js', 'drives.js', 'network.js', 'graphics-card.js', 'power-plan.js', 'game-mode.js', 'ports.js', 'island-footprint.js', 'system-pages.js', 'system-ask.js', 'island-actions.js', 'rick-actions.js', 'rick-looks.js', 'do-for-rick.js', 'rick-writes.js', 'rick-system.js'],
    { ...known, isOff: what => ({ problem: what + ' is turned off' }), console: { error() {} } }, ['doForRick', 'checkForRick', 'timersNow: () => timers', 'cfgNow: () => cfg']);
  heard.hardware({ devices: [], controllers: [], drives });
  const acts = [], act = (name, input = {}) => loaded.doForRick({ name, input }, acts);
  return { ...loaded, known, sent, watched, kept, acts, act, look: async part => plain((await act('system.look', { part })).result) };
}
const stick = { letter: 'E:', name: 'KEY', free: GB, total: 8 * GB, place: 'external', device: 'usb1' }, inside = { ...stick, letter: 'C:', name: '', place: 'internal', device: null };

test('what is measured only on screen is measured for him, and left again', async () => {
  const { look, watched, sent } = load();
  assert.deepEqual(await look('island'), { island: { memory_mb: 100, processor_percent: 1.5, parts: [{ part: 'foot.screen', memory_mb: 100, processor_percent: 1.5 }] }, rick: { memory_mb: 50, processor_percent: 1.5, parts: [{ part: 'foot.hearing', memory_mb: 50, processor_percent: 1.5 }] }, computer_memory_mb: 32768, disk: '700 MB' });
  assert.deepEqual(plain(sent.filter(([command]) => command === 'footprint_watch').map(([, { wanted }]) => wanted)), [true, false]);
  assert.equal((await look('computer')).processor_percent, 12);
  assert.deepEqual(watched.map(({ stats }) => stats), [true, false]);
});

test('a part that is on the screen goes on being measured', async () => {
  const { look, sent, known } = load({ exp: 'hub' });
  known.S.tab = 'sys';
  await look('computer');
  assert.ok(!sent.some(([command, given]) => command === 'watching' && !given.stats));
});

test('the sound goes to the device that was named, and comes back with undo', async () => {
  const { act, acts, sent } = load(), used = () => plain(sent.filter(([command]) => command === 'use_sound_output').map(([, { id }]) => id));
  assert.equal((await act('sound.output', { name: 'airpods' })).result, 'done');
  await acts[0].undo();
  assert.deepEqual(used(), ['b', 'a']);
  assert.match((await act('sound.output', { name: 'tv' })).error, /none_of_that tv/); assert.match((await act('sound.output', { name: 'e' })).error, /which_one/);
});

test('one program is turned down, and a silent one is heard again only when asked for', async () => {
  const { act, acts, sent } = load(), orders = () => plain(sent.filter(([what]) => what.startsWith('app_')));
  await act('app.volume', { app: 'spotify', percent: 20 }); acts[0].undo();
  assert.deepEqual(orders(), [['app_volume', ['Spotify', 20]], ['app_volume', ['Spotify', 80]]]);
  await act('app.volume', { app: 'discord', percent: 40 });
  assert.deepEqual(orders().slice(2), [['app_volume', ['Discord', 40]], ['app_mute', 'Discord']]);
});

test('only what can be taken out is ejected, and only a port that was seen is ended', async () => {
  const { checkForRick, act, look, sent } = load({ drives: [inside, stick] }), check = (name, input) => checkForRick({ name, input });
  assert.match(check('drive.eject', { name: 'C' }), /no_eject/); assert.equal(check('drive.eject', { name: 'e:' }), ''); assert.equal(check('drive.eject', { name: 'key' }), ''); assert.match(check('drive.eject', { name: 'K' }), /no_eject/);
  assert.match(check('port.stop', { port: 3000 }), /no such id/);
  assert.equal((await look('ports'))[0].may_stop, true); assert.equal(check('port.stop', { port: 3000 }), '');
  await act('port.stop', { port: 3000 });
  assert.deepEqual(plain(sent.find(([command]) => command === 'stop_port')[1]), { port: 3000, process: 7 });
});

test('a plan the computer does not have is not promised', async () => {
  const { act, acts, sent } = load();
  assert.match((await act('power.plan', { plan: 'ultimate' })).error, /no_plan/);
  await act('power.plan', { plan: 'high' }); acts[0].undo();
  assert.deepEqual(plain(sent.filter(([command]) => command === 'use_plan').map(([, { plan }]) => plan)), ['high', 'balanced']);
});

test('settings, notices and quiet hours change with a way back', async () => {
  const { act, acts, cfgNow, checkForRick } = load(), cfg = cfgNow();
  await act('setting.switch', { setting: 'message', on: false }); assert.deepEqual(plain(cfg.off), ['message']); acts.pop().undo(); assert.deepEqual(plain(cfg.off), []);
  await act('setting.switch', { setting: 'keep_notices_in_full_screen', on: false }); assert.equal(cfg.gamemode, false);
  await act('setting.switch', { setting: 'answer_time', on: true }); assert.equal(cfg.ping, true);
  await act('quiet.set', { on: true, from: 23 }); assert.deepEqual(plain(cfg.quiet), { on: true, from: 23, to: 7 }); acts.at(-1).undo(); assert.equal(cfg.quiet.on, false);
  assert.match(checkForRick({ name: 'quiet.set', input: { on: true, from: 7 } }), /same_hour/);
});

test('a timer is paused, goes on, gets more time and ends, and which one has to be clear', async () => {
  const one = { id: 1, name: 'Cake', base: 600, all: 600, end: NOW + 600000, left: 600, pomo: null }, { act, acts, timersNow, checkForRick } = load({ timers: [one] }), change = (change, more = {}) => act('timer.change', { change, ...more });
  await change('pause'); assert.equal(timersNow()[0].end, 0); await change('resume'); assert.ok(timersNow()[0].end > 0);
  await change('add', { seconds: 60 }); assert.equal(timersNow()[0].all, 660); acts.at(-1).undo(); assert.equal(timersNow()[0].all, 600);
  assert.ok(checkForRick({ name: 'timer.change', input: { change: 'add' } }));
  await change('cancel', { timer: 'cake' }); assert.equal(timersNow().length, 0); acts.at(-1).undo(); assert.equal(timersNow().length, 1);
  timersNow().push({ ...one, id: 2, name: 'Tea' });
  assert.match(checkForRick({ name: 'timer.change', input: { change: 'pause' } }), /which_timer/); assert.equal(checkForRick({ name: 'timer.change', input: { change: 'pause', timer: '2' } }), '');
});

test('a note is changed only where the piece is found once, and nothing else in it is lost', async () => {
  const { act, acts, kept, checkForRick } = load(), check = input => checkForRick({ name: 'note.change', input: { id: 'n1', ...input } });
  assert.match(check({ old: 'milk', new: 'tea' }), /more than once/); assert.match(check({ old: 'eggs', new: 'tea' }), /not in the note/);
  await act('note.change', { id: 'n1', old: 'bread', new: 'cake' }); assert.equal(kept.notes.get('n1').text, 'milk\ncake\nmilk');
  await act('note.change', { id: 'n1', new: 'eggs' }); assert.equal(kept.notes.get('n1').text, 'milk\ncake\nmilk\neggs');
  acts[0].undo(); assert.equal(kept.notes.get('n1').text, 'milk\nbread\nmilk');
  await act('note.pin', { id: 'n1', on: true }); assert.equal(kept.notes.get('n1').pinned, true);
});

test('a reminder is put off to a time ahead, and a done one is found and comes back', async () => {
  const { act, kept } = load();
  assert.deepEqual((await act('reminders.list')).result.length, 0); assert.equal((await act('reminders.list', { which: 'done' })).result[0].id, 'r1');
  await act('reminder.reopen', { id: 'r1' }); assert.equal(kept.reminders.get('r1').doneAt, null);
  await act('reminder.putoff', { id: 'r1', when: '2026-12-24T09:00' }); assert.equal(kept.reminders.get('r1').putOff, +new Date(2026, 11, 24, 9));
  assert.match((await act('reminder.putoff', { id: 'r1', when: '2026-12-22T09:00' })).error, /has passed/);
});
