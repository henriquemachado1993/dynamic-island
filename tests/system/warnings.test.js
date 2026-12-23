const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const GB = 1073741824;
function setUp({ quiet = false, pending = false } = {}) {
  const windows = { pending }, heard = {}, flashed = [], kept = {}, timers = [], clock = { now: 1e12 };
  class Clock extends Date { constructor(...given) { super(...(given.length ? given : [clock.now])) } static now() { return clock.now } }
  const known = {
    P: {}, N: {}, A: {}, S: {}, RANK: {}, GIGABYTE: GB, hardware: { drives: [] }, Date: Clock, load: (key, other) => kept[key] ?? other, store: (key, value) => { kept[key] = value }, allowed: () => !quiet,
    listen: (event, hear) => { heard[event] = hear }, invoke: async () => windows.pending, flash: (kind, _, given) => flashed.push([kind, given]), setTimeout: run => timers.push(run), clearTimeout: () => { timers.length = 0 }, tr: String, I: String, esc: String,
  };
  const loaded = loadScripts(['reminder-words.js', 'warnings.js'], known, ['watchDrives', 'watchRestart', 'restartTime', 'turnOff: () => { turnedOffAt = Date.now() }', 'sees: drives => { hardware.drives = drives; watchDrives() }']);
  const kinds = () => flashed.map(([kind, given]) => given?.online === undefined ? kind : given.online ? 'back' : 'gone');
  const wait = ms => { clock.now += ms; timers.splice(0).forEach(run => run()) };
  return { windows, heard, flashed, kinds, kept, clock, wait, ...loaded };
}
const drive = (free, total = 930, place = 'internal') => ({ letter: 'C:', free: free * GB, total: total * GB, place });

test('a full drive is told once, and again only after room was made', () => {
  const { sees, kinds } = setUp();
  for (const free of [18, 17, 21, 18]) sees([drive(free)]);
  assert.deepEqual(kinds(), ['fulldrive']);
  sees([drive(60)]); sees([drive(18)]);
  assert.equal(kinds().length, 2);
});

test('plenty of room, a small drive in order and a USB stick say nothing', () => {
  const { sees, kinds } = setUp();
  sees([drive(80), drive(15, 100), drive(1, 32, 'external'), drive(5, 4000, 'network')]);
  assert.deepEqual(kinds(), []);
});

test('in quiet hours it stays owed', () => {
  const { sees, kept } = setUp({ quiet: true });
  sees([drive(18)]);
  assert.equal(kept.fulldrives, undefined);
});

test('only an internet gone for a while is told, and then its return', () => {
  const { heard, wait, kinds } = setUp(), on = { online: true, network: true }, off = { online: false, network: true };
  heard.internet(on); heard.internet(off); heard.internet(on); wait(10000);
  assert.deepEqual(kinds(), []);
  heard.internet(off); wait(10000); heard.internet(on);
  assert.deepEqual(kinds(), ['gone', 'back']);
});

test('waking up is not losing the internet, and neither is turning Wi-Fi off here', () => {
  const slept = setUp(), on = { online: true, network: true }, off = { online: false, network: false };
  slept.heard.internet(on); slept.heard.internet(off); slept.wait(8 * 3600000); slept.heard.internet(on); slept.wait(10000);
  assert.deepEqual(slept.kinds(), []);
  const wanted = setUp();
  wanted.heard.internet(on); wanted.turnOff(); wanted.heard.internet(off); wanted.wait(10000);
  assert.deepEqual(wanted.kinds(), []);
});

test('starting without internet is not news', () => {
  const { heard, wait, kinds } = setUp();
  heard.internet({ online: false, network: false }); wait(10000);
  assert.deepEqual(kinds(), []);
});

test('the restart is told once until it happens', async () => {
  const { watchRestart, kinds, windows } = setUp({ pending: true });
  await watchRestart(); await watchRestart();
  assert.deepEqual(kinds(), ['restart']);
  windows.pending = false; await watchRestart();
  windows.pending = true; await watchRestart();
  assert.equal(kinds().length, 2);
});

test('it is remembered at six, or the next morning when that is past', () => {
  const { restartTime } = setUp(), hour = at => new Date(restartTime(at));
  assert.deepEqual([hour(new Date(2026, 11, 22, 14)).getDate(), hour(new Date(2026, 11, 22, 14)).getHours()], [22, 18]);
  assert.deepEqual([hour(new Date(2026, 11, 22, 17, 45)).getDate(), hour(new Date(2026, 11, 22, 17, 45)).getHours()], [23, 9]);
});
