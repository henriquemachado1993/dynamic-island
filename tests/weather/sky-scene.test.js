const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

/* a monitor of 240 pictures a second */
function load(motion, { less = false } = {}) {
  let ask = null, now = 1000, pictures = 0, timers = [], id = 0, wanted = { top: [0, 0, 0], bottom: [0, 0, 0], wind: 0, sun: 0 };
  const canvas = { width: 0, height: 0, setAttribute() {}, getContext: () => ({ setTransform() {} }) }, looks = [], classes = new Set();
  const known = {
    cfg: { motion, pos: 'top' }, matchMedia: () => ({ matches: less }), lessMotion: { matches: less }, document: { createElement: () => canvas }, WAKES_BEFORE_MS: 9, Date: { now: () => now }, toHex: String, forecastInView: () => ({}), skyOf: () => wanted,
    skyBetween: (from, to, share) => ({ ...to, sun: from.sun + (to.sun - from.sun) * share }), drawSky: (ink, size, look) => { pictures++; looks.push(look.sun) }, view: { offsetWidth: 540, offsetHeight: 500 },
    isl: { prepend() {}, classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) }, style: { getPropertyValue: () => '', setProperty() {}, removeProperty() {} } },
    SIGHT_CHANGED: [], isSeen: () => !known.isHidden,
    requestAnimationFrame: act => { ask = act; return 1 }, cancelAnimationFrame: () => { ask = null }, setTimeout: (act, wait) => { timers.push({ act, at: now + wait, id: ++id }); return id }, clearTimeout: gone => { timers = timers.filter(timer => timer.id !== gone) }
  };
  const scene = loadScripts(['motion.js', 'sky-scene.js'], known, ['lightSky']);
  const run = seconds => { const before = pictures; for (let i = 0; i < seconds * 240; i++) { now += 1000 / 240; const due = timers.filter(timer => timer.at <= now); timers = timers.filter(timer => timer.at > now); due.forEach(timer => timer.act()); const act = ask; ask = null; act?.(now) } return pictures - before };
  return { ...scene, known, run, canvas, looks, becomes: sun => { wanted = { ...wanted, sun } }, isAsleep: () => !ask && !timers.length };
}

test('hidden behind a game or with the computer locked it is not drawn, and goes on when it is back', () => {
  const scene = load('60'); scene.lightSky(true); scene.run(0.5);
  scene.known.isHidden = true; scene.run(0.1);
  assert.equal(scene.run(1), 0); assert.equal(scene.isAsleep(), true);
  scene.known.isHidden = false; scene.known.SIGHT_CHANGED.forEach(tell => tell());
  assert.ok(scene.run(1) > 50);
});

test('the sky moves at the rate the user picked', () => {
  for (const [motion, rate] of [['30', 30], ['60', 60], ['144', 144], ['native', 240]]) {
    const scene = load(motion); scene.lightSky(true);
    const pictures = scene.run(1);
    assert.ok(Math.abs(pictures - rate) <= 3, `${motion}: ${pictures}`);
  }
});

test('out of the screen nothing runs and nothing is kept', () => {
  const scene = load('native'); scene.lightSky(true); scene.run(1); scene.lightSky(false); scene.run(1);
  assert.equal(scene.run(5), 0); assert.ok(scene.isAsleep()); assert.equal(scene.canvas.width, 0);
});

test('a new sky comes in little by little, as fast at any rate', () => {
  const ways = ['30', 'native'].map(motion => { const scene = load(motion); scene.lightSky(true); scene.run(1); scene.becomes(1); scene.lightSky(true); scene.run(0.9); return scene });
  for (const { looks } of ways) looks.slice(1).forEach((sun, i) => assert.ok(sun - looks[i] < 0.05));
  const [slow, fast] = ways.map(({ looks }) => looks.at(-1));
  assert.ok(slow > 0.4 && slow < 0.95 && Math.abs(slow - fast) < 0.06, `${slow} ${fast}`);
});

test('for less motion there is one picture and no clock', () => {
  const scene = load('native', { less: true }); scene.lightSky(true);
  assert.equal(scene.run(2), 0); assert.ok(scene.isAsleep()); assert.ok(scene.canvas.width > 0);
});
