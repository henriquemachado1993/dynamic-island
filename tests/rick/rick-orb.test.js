const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const ink = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
/* a monitor of 240 pictures a second, and one ball on the screen */
function load({ motion, less = false, choices = [] }) {
  let ask = null, wake = null, pictures = 0, now = 1000;
  const canvasOf = mode => ({ clientWidth: 54, dataset: { mode }, getContext() { pictures++; this.drawn = (this.drawn ?? 0) + 1; return ink } }), canvas = canvasOf(), box = { className: '', style: {}, setAttribute() {}, append() {}, classList: { contains: () => false } };
  const balls = choices.map(canvasOf), known = {
    cfg: { motion, rick: { on: true } }, rickEars: { stage: 'listening' }, rickTalk: null, rickBusy: () => false, isFree: () => !!known.free, view: { querySelectorAll: () => balls }, frame: { append() {} }, isBallHome: () => true, tr: String, matchMedia: () => ({ matches: less }), lessMotion: { matches: less }, devicePixelRatio: 1,
    document: { createElement: kind => kind === 'canvas' ? canvas : box }, requestAnimationFrame: act => { ask = act; return 1 }, setTimeout: (act, wait) => { wake = { act, at: now + wait }; return 1 }, clearTimeout: () => { wake = null }
  };
  const island = loadScripts(['motion.js', 'mode-colors.js', 'rick-orb.js'], known, ['wakeOrb', 'hearLoudness', 'MODE_COLORS', 'modeInUse', 'state: () => ({ orbLoud, orbSpeed })', 'closeMicrophone: () => { rickEars = null }']);
  const run = seconds => { const before = pictures; for (let i = 0; i < seconds * 240; i++) { now += 1000 / 240; if (wake?.at <= now) { const { act } = wake; wake = null; act() } const act = ask; ask = null; act?.(now) } return pictures - before };
  island.wakeOrb();
  return { ...island, known, canvas, balls, ears: known.rickEars, run, isAsleep: () => !ask && !wake };
}

test('the ball is drawn as often as the user chose for what moves', () => {
  for (const [motion, wanted] of [['30', 30], ['60', 60], ['144', 144], ['native', 240]]) {
    const pictures = load({ motion }).run(1);
    assert.ok(Math.abs(pictures - wanted) <= 2, `${motion}: ${pictures}`);
  }
});

test('it swells the same at any rate, and with the microphone closed it calms down and sleeps', () => {
  const sizes = ['30', 'native'].map(motion => { const ball = load({ motion }); ball.ears.stage = 'hearing'; ball.hearLoudness(1); ball.run(0.2); return ball.state().orbLoud });
  assert.ok(sizes[0] > 0.9 && Math.abs(sizes[0] - sizes[1]) < 0.05, sizes.join(' '));
  const ball = load({ motion: 'native' });
  ball.run(1); assert.equal(ball.isAsleep(), false);
  ball.closeMicrophone(); ball.run(3);
  assert.equal(ball.isAsleep(), true);
});

test('for who asked for less motion one picture is enough', () => {
  const ball = load({ motion: 'native', less: true });
  assert.equal(ball.run(1), 1);
});

test('each mode has colours of its own, and the one without questions wins over the chosen one', () => {
  const { MODE_COLORS, modeInUse, known } = load({ motion: '30' });
  assert.deepEqual(Object.keys(MODE_COLORS), ['manual', 'plan', 'auto', 'files', 'free']);
  for (const part of ['base', 'tint']) assert.equal(new Set(Object.values(MODE_COLORS).map(colors => colors[part])).size, 5);
  for (const { lights } of Object.values(MODE_COLORS)) assert.equal(lights.length, 4);
  const shown = [];
  for (const mode of ['plan', 'one of another version', undefined]) { known.cfg.rick.mode = mode; shown.push(modeInUse()) }
  assert.deepEqual(shown, ['plan', 'auto', 'auto']);
  known.free = true;
  assert.equal(modeInUse(), 'free');
});

test('the balls of the modes to choose are drawn once, and his changes colour while still', () => {
  const { balls, run, closeMicrophone, known, canvas, wakeOrb } = load({ motion: '30', choices: ['manual', 'free'] });
  run(1);
  assert.deepEqual(balls.map(({ drawn, drawnMode }) => [drawn, drawnMode]), [[1, 'manual'], [1, 'free']]);
  closeMicrophone(); run(3);
  const before = canvas.drawn;
  known.cfg.rick.mode = 'plan'; wakeOrb(); run(0.1);
  assert.deepEqual([canvas.drawn, canvas.drawnMode], [before + 1, 'plan']);
});

test('the ball waits beside the island with no ground behind it, which looked like a border', () => {
  const { readFileSync } = require('node:fs'), { join } = require('node:path');
  const rules = ['style.css', 'rick/talk/rick.css'].flatMap(file => [...readFileSync(join(__dirname, '../../src', file), 'utf8').matchAll(/([^{}]+)\{([^{}]*)\}/g)]);
  const ofSeat = rules.filter(([, names]) => names.split(',').some(name => /#seat$/.test(name.trim())));
  assert.ok(ofSeat.length);
  for (const [rule] of ofSeat) assert.doesNotMatch(rule, /background|box-shadow/);
});
