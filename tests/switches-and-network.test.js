const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

const tick = () => new Promise(setImmediate);
function load(files, wanted, more = {}) {
  const heard = {}, asked = [], flashed = [];
  const known = {
    P: {}, N: {}, A: {}, S: {}, RANK: {}, TAB_SHOWN: {}, ranges: {}, values: {}, cfg: { ping: false }, sys: { bluetooth: [] }, document: { addEventListener() {} }, performance, AbortController, setTimeout, clearTimeout,
    tr: (key, blanks) => key + (blanks?.names ?? ''), esc: String, I: String, bt: String, rng: String, T: String, oneDecimal: n => n.toFixed(1), draw() {}, store() {}, console: { error() {} },
    listen: (event, hear) => { heard[event] = hear }, invoke: async (command, given) => { asked.push([command, { ...given }]); return more[command] ?? true }, flash: kind => flashed.push(kind), ...more
  };
  return { ...known, heard, asked, flashed, ...loadScripts(files, known, wanted) };
}

test('turning off Bluetooth asks first when the mouse depends on it', async () => {
  const { A, TAB_SHOWN, asked, switchRows } = load(['switches.js'], ['switchRows'], { radios: { wifi: true, bluetooth: true, remote: false }, sys: { bluetooth: [{ kind: 'mouse', name: 'MX' }] } });
  TAB_SHOWN.now(true); await tick();
  A.radio('bluetooth');
  assert.match(switchRows(), /radio\.lose_devicesMX/);
  assert.ok(!asked.some(([command]) => command === 'switch_radio'));
  A.radiooff();
  assert.deepEqual(asked.find(([command]) => command === 'switch_radio')[1], { name: 'bluetooth', on: false });
});

test('Wi-Fi asks first only in a remote session', async () => {
  for (const [remote, asks] of [[true, true], [false, false]]) {
    const { A, TAB_SHOWN, asked } = load(['switches.js'], ['switchRows'], { radios: { wifi: true, bluetooth: null, remote } });
    TAB_SHOWN.now(true); await tick();
    A.radio('wifi');
    assert.equal(asked.some(([command]) => command === 'switch_radio'), !asks);
  }
});

test('Wi-Fi shows the network it is on, and never one while it is off', async () => {
  const shown = async radios => { const { TAB_SHOWN, switchRows } = load(['switches.js'], ['switchRows'], { radios: { bluetooth: null, remote: false, ...radios } }); TAB_SHOWN.now(true); await tick(); return switchRows() };
  assert.match(await shown({ wifi: true, network: 'Casa 5G' }), /<small>Casa 5G/);
  assert.match(await shown({ wifi: true, network: null }), /<small>radio\.on/);
  assert.match(await shown({ wifi: false, network: 'Casa 5G' }), /<small>radio\.off/);
});

test('a computer without radios or an adjustable screen shows nothing', async () => {
  const { heard, TAB_SHOWN, switchRows } = load(['switches.js'], ['switchRows'], { radios: { wifi: null, bluetooth: null, remote: false } });
  TAB_SHOWN.now(true); heard.brightness([]); await tick();
  assert.equal(switchRows(), '');
});

test('each screen has its own brightness, by name, and moving one leaves the other', async () => {
  const typed = {}, paint = () => {}, document = { addEventListener: (event, act) => { typed[event] = act } };
  const { heard, asked, switchRows, values } = load(['switches.js'], ['switchRows'], { document, paint });
  heard.brightness([{ id: 'built-in', name: '', percent: 40 }, { id: '\\\\?\\DISPLAY#A', name: 'MSI G271', percent: 90 }]);
  assert.match(switchRows(), /radio\.own_screen[\s\S]*MSI G271/);
  typed.input({ target: { dataset: { in: 'light', name: '1' }, value: '20' } });
  assert.deepEqual(asked, [['set_brightness', { id: '\\\\?\\DISPLAY#A', percent: 20 }]]);
  assert.deepEqual([values.light('0'), values.light('1')], ['40%', '20%']);
});

test('a single screen needs no name beside its brightness', () => {
  const { heard, switchRows } = load(['switches.js'], ['switchRows']);
  heard.brightness([{ id: 'x', name: 'MSI G271', percent: 90 }]);
  assert.doesNotMatch(switchRows(), /class="who"/);
});

test('nothing is sent to the internet until asked, and only while the tab is open', () => {
  const { A, TAB_SHOWN, asked, networkCard } = load(['network.js'], ['networkCard'], { fetch() { throw Error('sent') } });
  networkCard(); TAB_SHOWN.sys(true);
  assert.deepEqual(asked.at(-1), ['ping_watch', { wanted: false }]);
  A.pingswitch();
  assert.deepEqual(asked.at(-1), ['ping_watch', { wanted: true }]);
  TAB_SHOWN.sys(false);
  assert.deepEqual(asked.at(-1), ['ping_watch', { wanted: false }]);
});

test('the speed counts only after the connection warmed up', () => {
  const clock = { now: 0 };
  const { speedometer } = load(['network.js'], ['speedometer'], { performance: { now: () => clock.now } });
  const meter = speedometer(() => {});
  meter.add(9e9);
  clock.now = 1300; meter.add(9e9);
  assert.equal(meter.isOver(), false);
  // 12.5 million bytes in a second are 100 megabits.
  clock.now = 2300; meter.add(12.5e6);
  assert.equal(meter.speed(), 100);
  clock.now = 9000;
  assert.equal(meter.isOver(), true);
});

test('without internet the test says so instead of showing zero', async () => {
  const { A, networkCard } = load(['network.js'], ['networkCard'], { fetch: async () => { throw Error('offline') } });
  A.testspeed();
  for (let i = 0; i < 5; i++) await tick();
  assert.match(networkCard(), /common\.offline/);
});
