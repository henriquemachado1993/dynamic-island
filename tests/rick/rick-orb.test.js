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
  const island = loadScripts(['motion.js', 'mode-colors.js', 'orb-detail.js', 'orb-looks.js', 'orb-bubbles.js', 'orb-gaze.js', 'out-of-sight.js', 'orb-rest.js', 'work-rhythm.js', 'work-drawings.js', 'work-scenes.js', 'rick-orb.js', 'work-ball.js'], known, ['wakeOrb', 'hearLoudness', 'MODE_COLORS', 'VIVID_MODES', 'ORB_LOOKS', 'modeInUse', 'lookInUse', 'eyesOver', 'modeTint', 'eyesNow: () => ({ gazeHeld, eyesClosed })', 'seatEyes', 'bubblePlaces', 'bubbleDepth', 'paintLook', 'REST_MOVES', 'newRest', 'moveRest', 'beginGesture', 'poseOf', 'poseBall', 'ballRest', 'painter: () => lookPainter', 'state: () => ({ orbLoud, orbSpeed })', 'closeMicrophone: () => { rickEars = null }']);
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
  assert.deepEqual(balls.map(({ drawn, drawnAs }) => [drawn, drawnAs]), [[1, 'manual lights'], [1, 'free lights']]);
  closeMicrophone(); run(3);
  const before = canvas.drawn;
  known.cfg.rick.mode = 'plan'; wakeOrb(); run(0.1);
  assert.deepEqual([canvas.drawn, canvas.drawnAs], [before + 1, 'plan lights']);
});

test('the ball waits beside the island with no ground behind it, which looked like a border', () => {
  const { readFileSync } = require('node:fs'), { join } = require('node:path');
  const rules = ['style.css', 'rick/talk/rick.css'].flatMap(file => [...readFileSync(join(__dirname, '../../src', file), 'utf8').matchAll(/([^{}]+)\{([^{}]*)\}/g)]);
  const ofSeat = rules.filter(([, names]) => names.split(',').some(name => /#seat$/.test(name.trim())));
  assert.ok(ofSeat.length);
  for (const [rule] of ofSeat) assert.doesNotMatch(rule, /background|box-shadow/);
});

test('every look has colours for each mode, and the freer the mode, the livelier the ball', () => {
  const { VIVID_MODES, MODE_COLORS, ORB_LOOKS, known } = load({ motion: '30' }), energies = Object.values(VIVID_MODES).map(({ energy }) => energy);
  assert.deepEqual(Object.keys(VIVID_MODES), Object.keys(MODE_COLORS));
  for (const { lights } of Object.values(VIVID_MODES)) assert.equal(lights.length, 4);
  assert.deepEqual([...energies], [...energies].sort((a, b) => a - b));
  for (const language of ['pt', 'en']) { const text = require('node:fs').readFileSync(require('node:path').join(__dirname, `../../src/lang/${language}.js`), 'utf8'); for (const look of Object.keys(ORB_LOOKS)) assert.ok(text.includes(`'look.${look}'`), look) }
});

test('the lights are what everyone starts with, and what is shown without a graphics card', () => {
  for (const [given, wanted] of [[{}, 'lights'], [{ look: 'hole' }, 'hole'], [{ look: 'of another version' }, 'lights'], [{ look: 'hole', hasCard: false }, 'lights'], [{ look: 'hole', hasCard: 'ANGLE (Google, Vulkan (SwiftShader Device))' }, 'lights'], [{ look: 'hole', hasCard: 'ANGLE (Intel UHD Graphics 620)' }, 'hole']]) assert.equal(load({ motion: '30', ...given }).lookInUse(), wanted, JSON.stringify(given));
});

test('another look sleeps as well when the microphone closes, with eyes too', () => {
  const ball = load({ motion: '30', look: 'metal', eyes: true });
  assert.ok(ball.run(1) > 20);
  ball.closeMicrophone(); ball.run(4);
  assert.equal(ball.isAsleep(), true);
});

test('the eyes follow a mouse that is close, and go back when it leaves', () => {
  const ball = load({ motion: '60', eyes: true });
  ball.closeMicrophone(); ball.run(4);
  ball.known.gaze([227, 27]); ball.run(1.5);
  const [across, up] = ball.eyesOver(ball.canvas).gaze;
  assert.ok(across > 0.95 && Math.abs(up) < 0.05, `${across} ${up}`);
  assert.equal(ball.isAsleep(), true, 'the mouse stopped');
  ball.known.gaze(null); ball.run(1.5);
  assert.deepEqual([ball.eyesOver(ball.canvas).gaze, ball.isAsleep()], [undefined, true]);
});

test('the looks to choose from move by themselves, as often as the user chose for what moves', () => {
  for (const [motion, wanted] of [['30', 30], ['60', 60], ['144', 144], ['native', 240]]) {
    const ball = load({ motion, previews: ['lights', 'hole'] });
    ball.closeMicrophone(); ball.run(4);
    const before = ball.balls.map(({ drawn }) => drawn); ball.run(1);
    for (const [i, { drawn }] of ball.balls.entries()) assert.ok(Math.abs(drawn - before[i] - wanted) <= 2, `${motion}: ${drawn - before[i]}`);
  }
  assert.equal(load({ motion: 'native', less: true, previews: ['hole'] }).run(1), 2, 'one picture of each is enough for who asked for less motion');
});

test('the place where the looks are drawn is a square that fits the largest of them', () => {
  const { paintLook, painter } = load({ motion: '30', look: 'hole' }), of = clientWidth => ({ clientWidth, getContext: () => ink });
  for (const [size, wanted] of [[62, 124], [92, 184], [40, 184], [124, 248]]) { paintLook(of(size), 'hole', 'auto', { turned: 1 }); assert.deepEqual([painter().canvas.width, painter().canvas.height], [wanted, wanted]) }
});

test('the eyes of the bubbles stay on them while they change, whatever he does', () => {
  const { seatEyes, bubblePlaces, bubbleDepth } = load({ motion: '60', look: 'bubbles', eyes: true });
  for (const size of [0.62, 0.92, 0.46]) {
    const canvas = {}; let outside = 0, farthest = 0, before = null;
    for (let i = 0; i < 1500; i++) {
      const time = i / 60 * 2.6, [across, up] = seatEyes(canvas, time, size, i * 1000 / 60).map(at => at / 1.12), places = bubblePlaces(time);
      for (const side of [-1, 1]) if (bubbleDepth(places, size, across + side * 0.07, up) < 0.4) outside++;
      if (before) farthest = Math.max(farthest, Math.hypot(across - before[0], up - before[1]));
      before = [across, up];
    }
    assert.ok(outside / 3000 < 0.02, `size ${size}: ${outside} of 3000 outside`);
    assert.ok(farthest < 0.12, `they jumped ${farthest}`);
  }
});

test('the effect of others is told where it comes from, on the page and beside it', () => {
  const { readFileSync } = require('node:fs'), { join } = require('node:path'), read = file => readFileSync(join(__dirname, '../..', file), 'utf8');
  for (const file of ['src/lang/pt.js', 'src/lang/en.js']) assert.match(read(file), /'look\.credit': '[^']*[Pp]owered by Paper Shaders'/);
  assert.match(read('src/rick/talk/paper-shaders-license.txt'), /Powered by Paper Shaders[\s\S]*Apache License/);
  assert.match(read('README.md'), /Paper Shaders\]\(https:\/\/shaders\.paper\.design\)/);
});
