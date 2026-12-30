const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const ink = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
/* a monitor of 240 pictures a second, and one ball on the screen */
function load({ motion, less = false, choices = [], previews = [], look, eyes = false, hasCard = true, rests = 'none', gestures = false }) {
  let ask = null, wake = null, pictures = 0, now = 1000;
  const canvasOf = mode => ({ insertAdjacentHTML() {}, clientWidth: 54, width: 300, height: 150, style: {}, dataset: { mode }, getBoundingClientRect: () => ({ x: 0, y: 0, width: 54, height: 54 }), addEventListener() {}, getContext(kind) { if (kind.startsWith('webgl')) return hasCard ? new Proxy({}, { get: (_, name) => name === 'getParameter' ? () => hasCard : ink.any, set: () => true }) : null; pictures++; this.drawn = (this.drawn ?? 0) + 1; return ink } }), canvas = canvasOf(), box = { className: '', style: {}, setAttribute() {}, append() {}, classList: { contains: () => false } };
  const balls = [...choices.map(canvasOf), ...previews.map(look => Object.assign(canvasOf(''), { dataset: { mode: '', look } }))], known = {
    ORB_SHADER: '', METABALLS_SHADER: '', AGENT_ENDED: [], frontAgent: () => undefined, sys: null, isVideo: () => false, isl: { getAnimations: () => [] }, bub: { getAnimations: () => [] }, areaChanges() {}, performance: { now: () => now }, invoke() {}, listen: (event, act) => { known[event] = act }, cfg: { motion, rick: { on: true, look, eyes, rests, gestures } }, rickEars: { stage: 'listening' }, rickTalk: null, rickBusy: () => false, isFree: () => !!known.free, view: { querySelectorAll: () => balls }, frame: { append() {} }, isBallHome: () => true, tr: String, matchMedia: () => ({ matches: less }), lessMotion: { matches: less }, console: { error() {} }, devicePixelRatio: 1,
    document: { documentElement: { classList: { toggle() {} } }, createElement: kind => kind === 'canvas' ? canvas : box }, requestAnimationFrame: act => { ask = act; return 1 }, setTimeout: (act, wait) => { wake = { act, at: now + wait }; return 1 }, clearTimeout: () => { wake = null }
  };
  const island = loadScripts(['motion.js', 'mode-colors.js', 'orb-detail.js', 'orb-looks.js', 'orb-bubbles.js', 'orb-gaze.js', 'out-of-sight.js', 'orb-rest.js', 'work-rhythm.js', 'work-drawings.js', 'work-scenes.js', 'rick-orb.js', 'work-ball.js'], known, ['wakeOrb', 'hearLoudness', 'MODE_COLORS', 'VIVID_MODES', 'ORB_LOOKS', 'modeInUse', 'lookInUse', 'eyesOver', 'modeTint', 'eyesNow: () => ({ gazeHeld, eyesClosed })', 'seatEyes', 'bubblePlaces', 'bubbleDepth', 'paintLook', 'BALL_GESTURES', 'REST_MOVES', 'newRest', 'moveRest', 'beginGesture', 'poseOf', 'poseBall', 'ballRest', 'painter: () => lookPainter', 'state: () => ({ orbLoud, orbSpeed })', 'closeMicrophone: () => { rickEars = null }', 'openMicrophone: () => { rickEars = { stage: "listening" }; wakeOrb() }']);
  const run = seconds => { const before = pictures; for (let i = 0; i < seconds * 240; i++) { now += 1000 / 240; if (wake?.at <= now) { const { act } = wake; wake = null; act() } const act = ask; ask = null; act?.(now) } return pictures - before };
  island.wakeOrb();
  return { ...island, known, canvas, balls, ears: known.rickEars, run, isAsleep: () => !ask && !wake };
}

const poseNow = ({ canvas }) => canvas.style.transform ?? '';
/* the microphone closed, and all that was going on over */
function atRest(given) { const ball = load({ motion: '60', ...given }); ball.closeMicrophone(); ball.run(3); return ball }

test('at rest he breathes or floats without end, and the ball already drawn is only moved', () => {
  for (const rests of ['breathe', 'float', 'both']) {
    const ball = atRest({ rests }), seen = new Set(), drawn = ball.canvas.drawn;
    for (let i = 0; i < 20; i++) { ball.run(0.1); seen.add(poseNow(ball)) }
    assert.ok(seen.size > 16, `${rests}: ${seen.size}`); assert.equal(ball.canvas.drawn, drawn, rests); assert.equal(ball.isAsleep(), false);
  }
});

test('without a movement and without gestures nothing is drawn, as it always was', () => {
  const ball = atRest({});
  assert.deepEqual([ball.isAsleep(), poseNow(ball)], [true, '']);
});

test('with gestures alone he sleeps between two of them', () => {
  const ball = atRest({ gestures: true }); let still = 0, moved = 0;
  for (let i = 0; i < 600; i++) { ball.run(0.1); if (poseNow(ball)) moved++; else still++ }
  assert.ok(moved > 40 && still > moved * 2, `${moved} ${still}`);
});

test('called in the middle of a gesture, he lets go of it at once', () => {
  const ball = atRest({ gestures: true });
  for (let i = 0; i < 300 && !ball.ballRest.gesture; i++) ball.run(0.05);
  assert.ok(ball.ballRest.gesture); ball.run(0.3);
  ball.openMicrophone(); ball.run(0.4);
  assert.deepEqual([ball.ballRest.gesture, poseNow(ball)], ['', '']);
  ball.run(20); assert.equal(poseNow(ball), '', 'none begins with the microphone open');
});

test('he stays still where nobody sees him, and for who asked for less motion', () => {
  for (const why of ['covered', 'away']) {
    const ball = atRest({ rests: 'both', gestures: true });
    ball.known[why](true); ball.run(4); assert.equal(ball.isAsleep(), true, why);
    ball.known[why](false); ball.run(1); assert.equal(ball.isAsleep(), false, why);
  }
  assert.equal(load({ motion: 'native', less: true, rests: 'both', gestures: true }).run(1), 1);
});

test('every gesture begins and ends where the ball was, and stays close to it', () => {
  const { BALL_GESTURES } = load({ motion: '60' });
  for (const [name, { pose }] of Object.entries(BALL_GESTURES)) {
    for (const end of [0, 1]) { const { across = 0, away = 0, wide = 1, tall = 1, tilt = 0, look = 0, blink = 0 } = pose(end); for (const [is, wanted] of [[across, 0], [away, 0], [wide, 1], [tall, 1], [tilt, 0], [look, 0], [blink, 0]]) assert.ok(Math.abs(is - wanted) < 0.001, `${name} at ${end}: ${is}`) }
    for (let part = 0; part <= 1; part += 0.01) { const { across = 0, away = 0, wide = 1, tall = 1 } = pose(part); assert.ok(Math.abs(across) <= 0.08 && Math.abs(away) <= 0.16 && Math.abs(wide - 1) <= 0.2 && Math.abs(tall - 1) <= 0.21, `${name} at ${part}`) }
  }
});

test('he bounces away from the edge of the screen, wherever the island is', () => {
  const { poseBall, known } = load({ motion: '60' }), pose = { across: 0, away: 0.1, wide: 1, tall: 1, tilt: 0 }, at = pos => { const ball = { style: {} }; known.cfg.pos = pos; poseBall(ball, pose); return ball.style.transform };
  assert.match(at('top'), /translate\(0\.00%,10\.00%\)/); assert.match(at('bottom'), /translate\(0\.00%,-10\.00%\)/);
});

test('eyes, breathing and gestures start on, also for who had the eyes off only because they started so', () => {
  const chosenFrom = rick => { const cfg = { rick }; loadScripts(['rick-choices.js'], { cfg, store() {} }, ['saveRick']); return [cfg.rick.eyes, cfg.rick.rests, cfg.rick.gestures] };
  assert.deepEqual(chosenFrom(undefined), [true, 'breathe', true]);
  assert.deepEqual(chosenFrom({ eyes: false }), [true, 'breathe', true]);
  assert.deepEqual(chosenFrom({ eyes: false, rests: 'none', gestures: false }), [false, 'none', false]);
});

test('at rest there is a picture only when it could be told from the one before, and a gesture has all of them', () => {
  const count = given => { const ball = atRest(given); let last = poseNow(ball), changes = 0; for (let i = 0; i < 240 * 4; i++) { ball.run(1 / 240); if (poseNow(ball) !== last) { changes++; last = poseNow(ball) } } return changes / 4 };
  const breathing = count({ motion: 'native', rests: 'breathe' }), floating = count({ motion: 'native', rests: 'float' });
  assert.ok(breathing > 15 && breathing < 45, `breathing ${breathing}`); assert.ok(floating > 30 && floating < 110, `floating ${floating}`);
  assert.ok(count({ motion: '30', rests: 'float' }) <= 31, 'never more than the user chose');
  const ball = atRest({ motion: 'native', gestures: true });
  for (let i = 0; i < 3000 && !ball.ballRest.gesture; i++) ball.run(0.01);
  const before = ball.ballRest.went; ball.run(1 / 240); assert.ok(ball.ballRest.went > before && ball.ballRest.went - before < 0.01);
});
