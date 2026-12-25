const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ sys = { bluetooth: [] }, answers = {} } = {}) {
  const heard = {}, flashed = [], asked = [], clock = { now: 1e6 };
  const known = {
    P: {}, N: {}, A: {}, S: {}, RANK: {}, EACH_COUNTS: new Set(), KIND_SYMBOLS: { gamepad: 'gamepad', mouse: 'mouse' }, sys, Date: { now: () => clock.now },
    tr: (key, blanks) => key + (blanks ? JSON.stringify(blanks) : ''), esc: text => String(text).replace(/</g, '&lt;'), I: name => `[${name}]`, bt: act => `<button data-do="${act}">`, charge: n => `${n}%`,
    oneDecimal: n => n.toFixed(1), bluetoothRows: () => '', draw() {}, next() {}, watchDrives() {}, listen: (event, hear) => { heard[event] = hear },
    invoke: async (command, given) => { asked.push(command); return answers[command] }, flash: (kind, _, given) => flashed.push([kind, given])
  };
  const loaded = loadScripts(['hardware.js', 'drives.js'], known, ['devicesCard', 'drivesCard', 'ejectDrive', 'watchControllers', 'soundTold: () => { outputToldAt = Date.now() }']);
  const names = () => flashed.map(([kind, given]) => `${kind} ${(given.devices ?? []).map(device => device.id).join('+')}`.trim());
  return { ...known, ...loaded, heard, flashed, names, asked, clock };
}
const device = (id, kind = 'mouse', name = id) => ({ id, kind, name });
const stick = { letter: 'F:', name: 'PHOTOS', free: 5e9, total: 32e9, place: 'external', device: 'stick' };

test('each device has its notice, and a dock full of them only one', () => {
  const { heard, names } = load();
  heard.plugged({ came: [device('a'), device('b')], left: [] });
  heard.plugged({ came: [], left: [device('a'), device('b'), device('c')] });
  assert.deepEqual(names(), ['plugged a', 'plugged b', 'unplugged a+b+c']);
});

test('a headset the sound just moved to is not told twice', () => {
  const { heard, names, soundTold, clock } = load();
  soundTold();
  heard.plugged({ came: [device('h', 'headset'), device('m')], left: [] });
  clock.now += 60000;
  heard.plugged({ came: [device('h', 'headset')], left: [] });
  assert.deepEqual(names(), ['plugged m', 'plugged h']);
});

test('only what can be taken out has the button, and names bring no HTML', () => {
  const { heard, drivesCard, devicesCard } = load();
  heard.hardware({ devices: [device('x', 'keyboard', '<b>k'), device('y', 'other')], controllers: [], drives: [{ letter: 'C:', name: '', free: 1e11, total: 1e12, place: 'internal', device: '' }, stick] });
  assert.deepEqual(drivesCard().match(/data-do="eject:.:/g), ['data-do="eject:F:']);
  assert.match(devicesCard(), /&lt;b>k/);
  assert.equal(devicesCard().match(/class="row"/g).length, 1);
});

test('what was ejected does not say goodbye, but what refused to leave does', async () => {
  for (const [result, told] of [['done', []], ['busy', ['unplugged stick']]]) {
    const { heard, ejectDrive, flashed, names } = load({ answers: { eject: result } });
    heard.hardware({ devices: [], controllers: [], drives: [stick] });
    await ejectDrive('F:');
    assert.equal(flashed.pop()[1].result, result);
    heard.plugged({ came: [], left: [device('stick', 'drive')] });
    assert.deepEqual(names(), told);
  }
});

test('a controller running low is told once, and again only after it was charged', () => {
  const { heard, flashed } = load(), say = (battery, charging = false) => heard.hardware({ devices: [], drives: [], controllers: [{ id: 'p', name: 'DualSense', battery, level: null, charging }] });
  say(45); say(15); say(15); say(15, true); say(15);
  assert.equal(flashed.length, 2);
});

test('an Xbox controller that Bluetooth already knows is not counted twice', () => {
  const pad = { id: 'x', kind: 'gamepad', name: 'Xbox', battery: 80 };
  const { heard, flashed } = load({ sys: { bluetooth: [pad] } });
  heard.hardware({ devices: [], drives: [], controllers: [{ id: 'xbox 0', name: 'Xbox', battery: null, level: 'low', charging: false }] });
  assert.deepEqual(flashed, []);
});

test('the Bluetooth of the computer is not listed, and what has no name says where it is plugged', () => {
  const { heard, devicesCard } = load();
  heard.hardware({ devices: [{ id: 'a', kind: 'bluetooth', name: 'Intel Wireless Bluetooth' }, { id: 'b', kind: 'input', name: '' }], drives: [], controllers: [] });
  assert.doesNotMatch(devicesCard(), /Intel/);
  assert.match(devicesCard(), /device\.input<\/span><small>device\.usb/);
});
