const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('./load-scripts.js');

const APP = readSource('app.js');
const KEY = APP.match(/const key = .*/)[0];

function load({ told = true, cfg = {}, running = {} } = {}) {
  const heard = {}, flashed = [], stored = {}, S = { exp: null, note: null, drop: false };
  const known = {
    S, V: {}, N: {}, sys: null, innerHeight: 800, cfg: { pos: 'top', keys: { label: 'Alt + Win + I' }, ...cfg }, INSISTENT: ['remind'], RANK: { ask: 4, message: 2, downloaded: 1, failed: 1 },
    running: () => running, act: () => Object.keys(running), load: () => told, store: (name, value) => { stored[name] = value }, flash: kind => flashed.push(kind),
    listen: (event, hear) => { heard[event] = hear }, draw() {}, tr: (text, blanks) => text + (blanks?.keys ?? ''), esc: String, I: String
  };
  const code = `${KEY}\n${readSource('tuck.js')}\n;({ key, tuck, comeBack, isTucked, leftOutWhileTucked, pushedToEdge })`;
  return { ...known, known, heard, flashed, stored, running, ...require('node:vm').runInNewContext(code, known) };
}

test('pushed to the edge, the island is a line until it is called back', () => {
  const { key, tuck, heard, running } = load();
  running.agent = true;
  assert.equal(key(), 'c-agent');
  tuck();
  assert.equal(key(), 'tucked');
  heard.called();
  assert.equal(key(), 'c-agent');
});

test('an important notice shows whole and then the line is back', () => {
  const { key, tuck, S, leftOutWhileTucked } = load();
  tuck();
  assert.deepEqual(['ask', 'message', 'failed', 'downloaded', 'vol'].map(leftOutWhileTucked), [false, false, false, true, true]);
  S.note = { k: 'ask' };
  assert.equal(key(), 'ask');
  S.note = null;
  assert.equal(key(), 'tucked');
  S.exp = 'hub';
  assert.equal(leftOutWhileTucked('vol'), false);
});

test('a reminder that waits for an answer cannot be pushed away and brings the island back', () => {
  const { key, tuck, S, running } = load();
  tuck(); running.remind = true;
  assert.equal(key(), 'c-remind');
  const waiting = load({ running: { remind: true } });
  waiting.tuck();
  assert.ok(!waiting.S.tucked);
  delete running.remind;
  assert.ok(S.tucked);
  assert.equal(key(), 'tucked');
});

test('only the first time it tells how to come back, and by a way that works', () => {
  const first = load({ told: false }), later = load();
  first.tuck(); later.tuck();
  assert.deepEqual([first.flashed, later.flashed], [['tucktip'], []]);
  assert.equal(first.stored.tucktold, true);
  assert.equal(first.N.tucktip()[2], 'tuck.back_keysAlt + Win + I');
  assert.equal(load({ cfg: { keys: null } }).N.tucktip()[2], 'tuck.back_tray');
});

test('a push counts by its length or by reaching the edge, never away from it', () => {
  const { pushedToEdge } = load(), bottom = load({ cfg: { pos: 'bottom' } }).pushedToEdge;
  assert.deepEqual([pushedToEdge(-15, 20), pushedToEdge(-9, 1), pushedToEdge(-9, 12), pushedToEdge(9, 1)], [true, true, false, false]);
  assert.deepEqual([bottom(-9, 799), bottom(-9, 780)], [true, false]);
});

test('the line takes no clicks', () => {
  const told = [], element = names => ({ classList: { contains: name => names.includes(name) }, querySelector: () => null, getBoundingClientRect: () => ({ x: 0, y: 0, width: 64, height: 3 }) });
  let run;
  const { areaChanges } = loadScripts(['island-area.js'], {
    isl: element(['tucked']), bub: element(['off']), S: {}, control() {}, clearTimeout() {}, setTimeout: next => { run = next },
    invoke: async (command, given) => { if (command === 'hit') told.push(given.rects.length) }
  }, ['areaChanges']);
  areaChanges(); run();
  assert.deepEqual(told, [0]);
});
