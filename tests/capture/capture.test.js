const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const area = loadScripts(['capture-area.js'], {}, ['pulledArea', 'movedArea', 'oppositeCorner', 'realArea', 'isWorthCapturing']);
const plain = value => JSON.parse(JSON.stringify(value));
const ROOM = { w: 1000, h: 600 };

test('an area is drawn in any direction and stays on the screen', () => {
  assert.deepEqual(plain(area.pulledArea({ x: 300, y: 200 }, { x: 100, y: 900 }, ROOM)), { x: 100, y: 200, w: 200, h: 400 });
  assert.deepEqual(plain(area.movedArea({ x: 900, y: 10, w: 80, h: 50 }, 500, -500, ROOM)), { x: 920, y: 0, w: 80, h: 50 });
  assert.equal(area.isWorthCapturing({ w: 200, h: 3 }), false);
});

test('pulling a corner keeps the opposite one', () => {
  assert.deepEqual(plain(area.oppositeCorner({ x: 10, y: 20, w: 100, h: 50 }, 'lt')), { x: 110, y: 70 });
  assert.deepEqual(plain(area.oppositeCorner({ x: 10, y: 20, w: 100, h: 50 }, 'rb')), { x: 10, y: 20 });
});

test('on a screen with scale the area is in real pixels, without a gap to its neighbour', () => {
  const left = area.realArea({ x: 0, y: 0, w: 33.4, h: 10 }, 1.5), right = area.realArea({ x: 33.4, y: 0, w: 20, h: 10 }, 1.5);
  assert.equal(left.x + left.w, right.x);
});

const wait = () => new Promise(resolve => setImmediate(resolve));
function load({ capture = {}, fails = [], covered = false } = {}) {
  const asked = [], heard = {}, flashed = [], ticks = [], emitted = [];
  let clock = 1000;
  const known = {
    P: {}, V: {}, N: {}, A: {}, SUB: {}, S: { covered, exp: null, note: null }, RANK: {}, values: {}, ranges: {}, summary: {}, shelf: [], view: { querySelector: () => ({ style: {} }) },
    cfg: { capture: { wait: '0', ...capture } }, store() {}, tr: (key, blanks) => blanks?.what ? key + ' ' + blanks.what : key, esc: String, I: String, T: String, C: String, bt: act => `[${act}]`, p2: n => String(n).padStart(2, '0'), fmt: String, mb: String, base: String, lowerFirst: String,
    toggle: (label, on) => `[${label} ${!!on}]`, line: (label, control) => label + control, back: String, intoRow: String, keysOf: () => null, draw() {}, paint() {}, arm() {}, next() { known.S.note = null }, keep: path => known.shelf.unshift(path), flash: (kind, ms, data) => { flashed.push([kind, data?.text ?? '']); known.S.note = { k: kind, ms, data } },
    listen: (event, hear) => { heard[event] = hear }, document: { addEventListener() {} }, Date: class extends Date { static now() { return clock } }, console: { error() {} },
    setInterval: act => { ticks.push(act); return ticks.length }, clearInterval() {}, invoke: async (command, given) => { asked.push([command, given]) },
    T_: { event: { emit: (event, given) => emitted.push([event, given]) }, core: { invoke: async (command, given) => { asked.push([command, given]); if (fails.includes(command)) throw command; return command === 'stop_recording' && !given.keep ? null : { path: 'made', kind: command === 'take_photo' ? 'photo' : 'video', seconds: 20, bytes: 10 } } } }
  };
  const made = loadScripts(['capture-choices.js', 'capture.js', 'recording.js', 'capture-done.js'], known, ['captureNaming', 'openChoosing', 'startCapture', 'goCapture', 'pauseRecording', 'endRecording', 'tapeTime', 'moveCut']);
  return { ...known, ...made, asked, heard, flashed, ticks, emitted, later: ms => { clock += ms }, commands: () => asked.map(([command]) => command) };
}

test('a capture is named by its moment, without what Windows refuses', () => {
  const { name } = load().captureNaming('photo', new Date(2026, 11, 3, 4, 5, 6));
  assert.equal(name, 'photo 2026-12-03 04.05.06');
});

test('nothing is captured until something is chosen', async () => {
  const { openChoosing, goCapture, heard, emitted, commands, S, flashed } = load();
  await openChoosing('photo'); goCapture();
  assert.deepEqual([emitted.at(-1)[0], commands().includes('take_photo')], ['capture_nudge', false]);
  heard.capture_chosen({ area: {}, title: '' }); heard.capture_key('go'); await wait();
  assert.deepEqual([commands().at(-1), S.choosing, flashed.at(-1)[0]], ['take_photo', null, 'captured']);
});

test('Esc during the countdown gives the recording up', async () => {
  const { openChoosing, goCapture, heard, ticks, commands, V } = load({ capture: { wait: '3' } });
  await openChoosing('video'); heard.capture_chosen({ area: {}, title: '' }); goCapture();
  assert.match(V.choose(), /count-down num">3/);
  ticks[0]();
  heard.capture_key('leave');
  assert.deepEqual([commands().at(-1), commands().includes('start_recording')], ['leave_choosing', false]);
});

test('the clock of the recording stands still while it is paused', async () => {
  const { openChoosing, goCapture, heard, pauseRecording, tapeTime, later } = load();
  await openChoosing('video'); heard.capture_chosen({ area: {}, title: '' }); goCapture(); await wait();
  later(5000); pauseRecording(); later(60000);
  assert.equal(tapeTime(), 5);
  pauseRecording(); later(2000);
  assert.equal(tapeTime(), 7);
});

test('throwing a recording away asks first, and keeps nothing', async () => {
  const { openChoosing, goCapture, heard, A, V, asked, shelf } = load();
  await openChoosing('video'); heard.capture_chosen({ area: {}, title: '' }); goCapture(); await wait();
  A.tapeask();
  assert.match(V['x-rec'](), /drop_ask/);
  A.tapedrop(); await wait();
  assert.deepEqual([asked.at(-1)[0], asked.at(-1)[1].keep, shelf.length], ['stop_recording', false, 0]);
});

test('a recording that cannot start says so and lets the screen go', async () => {
  const { openChoosing, goCapture, heard, flashed, commands, S } = load({ fails: ['start_recording'] });
  await openChoosing('video'); heard.capture_chosen({ area: {}, title: '' }); goCapture(); await wait(); await wait();
  assert.deepEqual([flashed.at(-1), commands().at(-1), S.choosing], [['failed', 'capture.failed'], 'leave_choosing', null]);
});

test('over an app in full screen nothing is asked: the whole screen is recorded', async () => {
  const { startCapture, commands } = load({ covered: true, capture: { wait: '3' } });
  startCapture('video'); await wait(); await wait();
  assert.deepEqual(commands(), ['choose_this_screen', 'start_recording']);
});

test('the ends of a cut never cross', async () => {
  const { openChoosing, goCapture, heard, endRecording, A, moveCut, ranges } = load();
  await openChoosing('video'); heard.capture_chosen({ area: {}, title: '' }); goCapture(); await wait();
  await endRecording(); A.capcut();
  moveCut('cutto', 0.5); moveCut('cutfrom', 0.9);
  assert.deepEqual([ranges.cutfrom(), ranges.cutto()], [450, 500]);
});

test('the pen keeps the way, and the other tools only the two ends', () => {
  const { nextPoints, isDrawn, arrowHead } = loadScripts(['mark-shapes.js'], {}, ['nextPoints', 'isDrawn', 'arrowHead']);
  const way = [{ x: 0, y: 0 }, { x: 5, y: 5 }], end = { x: 50, y: 0 };
  assert.deepEqual([nextPoints('pen', way, end).length, nextPoints('box', way, end).length], [3, 2]);
  assert.equal(isDrawn({ points: [way[0], { x: 1, y: 1 }] }), false);
  const [left, right] = arrowHead([way[0], end], 4);
  assert.ok(left.x < 50 && right.x < 50 && Math.abs(left.y + right.y) < 1e-9);
});
