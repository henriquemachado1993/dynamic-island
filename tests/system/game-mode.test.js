const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

/* the queue of notices as it is in app.js */
const QUEUE = readSource('app.js').match(/const RANK = [\s\S]*?\nconst close = /)[0].replace(/const close = $/, '');

function load() {
  const heard = {}, timers = [], asked = [], clock = { now: 1e9 };
  const known = {
    cfg: { gamemode: true, playbreak: '0' }, S: { note: null }, A: { set() {} }, N: {}, SUB: {}, values: {}, tm: 0, Date: { now: () => clock.now }, allowed: () => true, draw() {}, store() {},
    tr: (key, blanks) => key + (blanks?.n ?? ''), esc: String, I: String, p2: n => String(n).padStart(2, '0'), appIcon: () => '', T: String, back: String, toggle: String, seg: String, line: String,
    listen: (event, hear) => { heard[event] = hear }, invoke: command => asked.push(command), clearTimeout() {}, clearInterval() {}, setTimeout: run => timers.push(run), setInterval: run => timers.push(run),
    arm: ms => { known.armed = ms }, leftOutWhileTucked: () => false, isWatching: () => !!known.isOn
  };
  known.suggestUltimate = () => { known.suggested = true };
  const { flash, queue } = require('node:vm').runInNewContext(QUEUE + readSource('game-mode.js') + '\n;({ flash, queue: () => [S.note, ...waiting].filter(Boolean) })', known);
  const passes = () => timers.splice(0).forEach(run => run());
  return { ...known, known, heard, flash, passes, clock, asked, kinds: () => [...queue().map(({ k }) => k)], queue };
}

test('during full screen the notices wait, and become one that counts them', () => {
  const { heard, flash, passes, kinds, queue, known } = load();
  heard.covered(true);
  flash('message', 7000, { message: 1 }); flash('message', 7000, { message: 2 }); flash('downloaded', 7000, { paths: ['a'] }); flash('vol', 1800);
  assert.equal(known.armed, 0);
  heard.covered(false); passes();
  assert.deepEqual(kinds(), ['missed']);
  assert.equal(queue()[0].data.text, 'missed.messages2 · missed.downloads1');
  assert.equal(known.armed, 12000);
});

test('one thing alone is told as itself, and what wants an answer always is', () => {
  const alone = load();
  alone.heard.covered(true); alone.flash('downloaded', 7000, { paths: ['a'] }); alone.heard.covered(false); alone.passes();
  assert.deepEqual(alone.kinds(), ['downloaded']);
  const asking = load();
  asking.heard.covered(true);
  for (const kind of ['ask', 'message', 'review']) asking.flash(kind, 7000, {});
  asking.heard.covered(false); asking.passes();
  assert.deepEqual(asking.kinds(), ['ask', 'missed']);
});

test('nothing missed, nothing told', () => {
  const { heard, passes, kinds } = load();
  heard.covered(true); heard.covered(false); passes();
  assert.deepEqual(kinds(), []);
});

test('turned off, notices behave as before', () => {
  const { heard, flash, known } = load();
  known.cfg.gamemode = false;
  heard.covered(true); flash('message', 7000, {});
  assert.equal(known.armed, 7000);
});

test('a game that ends tells how long it was played, once', () => {
  const { heard, passes, clock, kinds, queue } = load();
  heard.game({ name: 'Forza', file: 'f' }); heard.covered(true);
  clock.now += 80 * 60000;
  heard.covered(false); heard.game(null); passes();
  assert.deepEqual(kinds(), ['missed']);
  assert.equal(queue()[0].data.played.time, 80 * 60000);
});

test('a game closed right away is not worth a notice', () => {
  const { heard, clock, kinds } = load();
  heard.game({ name: 'Forza', file: 'f' }); clock.now += 60000; heard.game(null);
  assert.deepEqual(kinds(), []);
});

test('the break is only counted when asked for, and sounds even in full screen', () => {
  const { heard, passes, asked, known, kinds } = load();
  heard.game({ name: 'Forza', file: 'f' }); passes();
  assert.deepEqual(asked, []);
  heard.game(null); known.cfg.playbreak = '60';
  heard.game({ name: 'Forza', file: 'f' }); heard.covered(true); passes();
  assert.deepEqual(asked, ['chime']);
  assert.deepEqual(kinds(), ['playbreak']);
});

test('after a series or a film, the summary says it was while watching', () => {
  const titleOf = (before, after) => {
    const { heard, flash, passes, queue, known } = load();
    known.isOn = before; heard.covered(true);
    flash('message', 7000, { message: 1 }); flash('message', 7000, { message: 2 });
    known.isOn = after; heard.covered(false); passes();
    return known.N.missed(queue()[0].data)[1];
  };
  assert.deepEqual([titleOf(true, false), titleOf(false, true), titleOf(false, false)], ['game.while_watching', 'game.while_watching', 'game.while_covered']);
});
