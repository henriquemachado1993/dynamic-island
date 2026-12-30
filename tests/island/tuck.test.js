const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

const APP = readSource('app.js');
const KEY = APP.match(/const key = .*/)[0];

function load({ told = true, cfg = {}, running = {} } = {}) {
  const heard = {}, flashed = [], stored = {}, S = { exp: null, note: null, drop: false };
  const known = {
    S, V: {}, N: {}, A: { hub() { S.exp = 'hub' } }, sys: null, innerHeight: 800, cfg: { pos: 'top', keys: { label: 'Alt + Win + I' }, ...cfg }, INSISTENT: ['remind'], RANK: { ask: 4, message: 2, downloaded: 1, failed: 1 },
    running: () => running, act: () => Object.keys(running), load: () => told, store: (name, value) => { stored[name] = value }, flash: kind => flashed.push(kind),
    listen: (event, hear) => { heard[event] = hear }, draw() {}, tr: (text, blanks) => text + (blanks?.keys ?? ''), esc: String, I: String, shortcutWorks: () => !!known.cfg.keys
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
  assert.equal(load({ cfg: { keys: null } }).N.tucktip()[2], 'tuck.back_click');
});

test('a push counts by its length or by reaching the edge, never away from it', () => {
  const { pushedToEdge } = load(), bottom = load({ cfg: { pos: 'bottom' } }).pushedToEdge;
  assert.deepEqual([pushedToEdge(-15, 20), pushedToEdge(-9, 1), pushedToEdge(-9, 12), pushedToEdge(9, 1)], [true, true, false, false]);
  assert.deepEqual([bottom(-9, 799), bottom(-9, 780)], [true, false]);
});

test('a click on the line brings the island back, closed', () => {
  const { V, A, S, tuck, key } = load({ running: { agent: true } });
  tuck();
  const [, act] = V.tucked().match(/data-do="(\w+)"/);
  A[act]();
  assert.equal(key(), 'c-agent');
  assert.equal(S.exp, null);
});

test('only the line takes clicks, not the place the island had', () => {
  const told = [], element = names => ({ classList: { contains: name => names.includes(name) }, querySelector: () => null, getBoundingClientRect: () => ({ x: 0, y: 0, width: 72, height: 5 }) });
  let run;
  const { areaChanges } = loadScripts(['island-area.js'], { isSeen: () => true,
    isl: element(['tucked']), bub: element(['off']), S: {}, control() {}, clearTimeout() {}, setTimeout: next => { run = next },
    invoke: async (command, given) => { if (command === 'hit') told.push(given.rects.map(({ w, h }) => [w, h])) }
  }, ['areaChanges']);
  areaChanges(); run();
  assert.equal(JSON.stringify(told), '[[[72,5]]]');
});

test('collapsing with nothing active uses the same line, and ends when something starts', () => {
  const { key, A, S, running, leftOutWhileTucked } = load({ cfg: { hide: true } });
  assert.equal(key(), 'tucked');
  // Nobody sent it away, so the volume still shows.
  assert.equal(leftOutWhileTucked('vol'), false);
  running.music = true;
  assert.equal(key(), 'c-music');
  delete running.music;
  A.untuck();
  assert.equal(S.exp, 'hub');
  assert.equal(load().key(), 'idle');
});

test('the line only answers to being clicked, pulled or held: nothing changes unseen', () => {
  const S = { tucked: true }, gone = new Set(), hears = {}, asked = [];
  const known = {
    S, gone, cfg: { pos: 'top' }, sys: { volume: 50 }, SCROLLING: '', act: () => ['music'], AMBIENT: [], INSISTENT: [], isTucked: () => S.tucked, isNotch: () => false,
    control: what => asked.push(what), showsVolume: () => false, flash() {}, paint() {}, draw() {}, document: { addEventListener() {} }, isl: { addEventListener: (type, act) => { hears[type] = act } }
  };
  const { swipe } = loadScripts(['gestures.js'], known, ['swipe']);
  assert.equal(swipe(1), false);
  assert.equal(gone.size, 0);
  require('node:vm').runInNewContext(APP.match(/isl\.addEventListener\('wheel'[\s\S]*?passive: true \}\);/)[0], known);
  const roll = () => hears.wheel({ target: { closest: () => null }, deltaX: 0, deltaY: 100 });
  roll();
  assert.deepEqual(asked, []);
  S.tucked = false; roll();
  assert.deepEqual(asked, ['volume']);
});

test('pushing the line of an island with nothing active does not keep it away later', () => {
  const { key, tuck, running } = load({ cfg: { hide: true } });
  tuck(); running.music = true;
  assert.equal(key(), 'c-music');
});
