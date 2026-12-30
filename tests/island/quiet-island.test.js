const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

const document = more => ({ addEventListener() {}, hidden: false, querySelectorAll: () => [], ...more });

test('no animation without end follows the screen: it moves in steps, and stops for less motion', () => {
  const css = readSource('style.css') + readSource('agent-signs.css'), endless = css.match(/animation:[^;}]*\binfinite\b[^;}]*/g) ?? [];
  for (const animation of endless) assert.match(animation, /steps\(/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\*\{[^}]*animation:none!important/);
});

test('the area is told once, and looked at rarely when nothing moves', () => {
  const told = [], pauses = [];
  let clock = 10000, run;
  const island = { width: 150, classList: { contains: () => false }, querySelector: () => null, getBoundingClientRect() { return { x: 0, y: 0, width: this.width, height: 36 } } };
  const { areaChanges } = loadScripts(['island-area.js'], { isSeen: () => true,
    isl: island, bub: { classList: { contains: () => true } }, S: {}, control() {}, Date: { now: () => clock }, clearTimeout() {},
    invoke: async (command, given) => { if (command === 'hit') told.push(given.rects[0].w) }, setTimeout: (next, pause) => { run = next; pauses.push(pause) }
  }, ['areaChanges']);
  const look = after => { clock += after; run(); return pauses.at(-1) };
  areaChanges();
  assert.equal(look(0), 150);
  assert.equal(look(150), 150);
  assert.equal(look(2000), 1000);
  assert.deepEqual(told, [150]);
  island.width = 640; areaChanges();
  assert.equal(pauses.at(-1), 0);
  assert.equal(look(0), 150);
  assert.deepEqual(told, [150, 640]);
});

test('the song goes on by itself, stops when paused and never passes its end', () => {
  let clock = 0;
  const known = { P: {}, V: {}, A: {}, N: {}, values: {}, ranges: {}, summary: {}, cfg: {}, S: {}, art: null, view: null, sys: null, listen() {}, setInterval() {}, setTimeout() {}, document: document(), Date: { now: () => clock } };
  const { heard, songTime, hears } = loadScripts(['music.js'], known, ['heard', 'songTime', 'hears: media => { sys = { media }; heard(media) }']);
  const song = { title: 'Song', position: 30, duration: 60, playing: true };
  hears(song); clock = 10000;
  assert.equal(songTime(), 40);
  hears({ ...song, position: 40, playing: false }); clock = 60000;
  assert.equal(songTime(), 40);
  hears({ ...song, position: 40, playing: true }); clock = 65000;
  assert.equal(songTime(), 45);
  clock = 200000;
  assert.equal(songTime(), 60);
});

test('each choice of smoothness gives its own number of steps, and an unknown one the calmest', () => {
  const { motionPaces } = loadScripts(['motion.js'], {}, ['motionPaces']), paces = choice => ({ ...motionPaces(choice) });
  assert.deepEqual(paces('30'), { turn: 'steps(90)', short: 'steps(3)', bars: 'steps(2)', barTime: 0 });
  assert.deepEqual(paces('60'), { turn: 'steps(180)', short: 'steps(6)', bars: 'steps(3)', barTime: 0.05 });
  assert.deepEqual(paces('240'), { turn: 'steps(720)', short: 'steps(24)', bars: 'steps(12)', barTime: 0.05 });
  assert.equal(paces('native').turn, 'linear');
  assert.deepEqual(paces(undefined), paces('30'));
});

test('what moves without end goes on from the same place after a redraw, and the rest is left alone', () => {
  const { keepPace } = loadScripts(['motion.js'], {}, ['keepPace']), move = iterations => ({ startTime: 700, effect: { getTiming: () => ({ iterations }) } });
  const [endless, once] = [move(Infinity), move(1)];
  keepPace({ getAnimations: () => [endless, once] });
  assert.deepEqual([endless.startTime, once.startTime], [0, 700]);
});

test('smoothness starts at the monitor\'s own rate', () => {
  assert.match(readSource('app.js'), /const cfg = \{[^\n]*motion: 'native'/);
});
