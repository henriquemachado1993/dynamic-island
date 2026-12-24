const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const ink = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
/* a monitor of 240 pictures a second, and one ball on the screen */
function load({ motion, less = false }) {
  let ask = null, wake = null, pictures = 0, now = 1000;
  const canvas = { clientWidth: 54, getContext: () => { pictures++; return ink } }, box = { className: '', style: {}, setAttribute() {}, append() {}, classList: { contains: () => false } };
  const known = {
    cfg: { motion, rick: { on: true } }, rickEars: { stage: 'listening' }, rickTalk: null, rickBusy: () => false, isFree: () => false, view: null, frame: { append() {} }, isBallHome: () => true, tr: String, matchMedia: () => ({ matches: less }), lessMotion: { matches: less }, devicePixelRatio: 1,
    document: { createElement: kind => kind === 'canvas' ? canvas : box }, requestAnimationFrame: act => { ask = act; return 1 }, setTimeout: (act, wait) => { wake = { act, at: now + wait }; return 1 }, clearTimeout: () => { wake = null }
  };
  const island = loadScripts(['motion.js', 'rick-orb.js'], known, ['wakeOrb', 'hearLoudness', 'state: () => ({ orbLoud, orbSpeed })', 'closeMicrophone: () => { rickEars = null }']);
  const run = seconds => { const before = pictures; for (let i = 0; i < seconds * 240; i++) { now += 1000 / 240; if (wake?.at <= now) { const { act } = wake; wake = null; act() } const act = ask; ask = null; act?.(now) } return pictures - before };
  island.wakeOrb();
  return { ...island, ears: known.rickEars, run, isAsleep: () => !ask && !wake };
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
