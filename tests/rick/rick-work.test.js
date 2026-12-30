const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const layer = () => ({ innerHTML: '', look: '', setAttribute(name, look) { this.look = look } });
function load({ rick = {}, less = false, pos = 'top' } = {}) {
  let now = 1000; const known = {}, home = { is: true }, canvas = { style: {}, previousElementSibling: layer(), nextElementSibling: layer(), insertAdjacentHTML() {} };
  Object.assign(known, {
    cfg: { pos, shape: 'pill', rick: { eyes: true, ...rick } }, sessions: [], AGENT_ENDED: [], SIGHT_CHANGED: [], sys: null, listen: (event, act) => { known[event] = act }, performance: { now: () => now }, lessMotion: { matches: less },
    isSeen: () => !known.isHidden, orbMood: () => known.mood ?? 'still', ball: { classList: { contains: () => home.is } }, ballCanvas: canvas, wakeOrb() {}, frontAgent: () => known.sessions[0], isVideo: ({ video }) => !!video, modeTint: () => '#f00', modeInUse: () => 'auto', gazeHeld: 0, nearing: (from, to, passed, slowness) => from + (to - from) * (1 - Math.exp(-passed / slowness))
  });
  const work = loadScripts(['orb-rest.js', 'work-rhythm.js', 'work-drawings.js', 'work-scenes.js', 'work-ball.js'], known, ['WORK_SCENES', 'sceneAt', 'STANDS', 'working', 'hearing', 'ballRest', 'moveWork', 'dressForWork', 'isAtWork', 'stillWork', 'eyesAtWork', 'handTyping', 'strokesBy', 'keyOfStroke', 'placeOnKeyboard', 'play: media => { sys = { media } }']);
  const run = seconds => { for (let i = 0; i < seconds * 25; i++) { now += 40; work.moveWork(40, now) } return work.dressForWork(work.STANDS()) };
  return { ...work, known, home, canvas, run, front: () => canvas.nextElementSibling.innerHTML, behind: () => canvas.previousElementSibling.innerHTML };
}
const session = (more = {}) => ({ agent: 'claude', asks: [], ...more });
const NUMBERS_GONE_WRONG = /NaN|undefined|null|Infinity/;

test('every scene is drawn whole at every moment, on both edges of the screen', () => {
  const { WORK_SCENES, sceneAt } = load();
  for (const name of Object.keys(WORK_SCENES)) for (const moment of ['work', 'wait', 'ask', 'done']) for (const before of ['', 'work', 'ask']) for (const isLow of [false, true]) for (let since = 0; since < 14; since += 0.13) {
    const { pose, back, front } = sceneAt(name, { moment, before, since, agent: 'codex', edge: 26.5, isLow });
    assert.doesNotMatch(back + front + JSON.stringify(pose), NUMBERS_GONE_WRONG, `${name} ${moment} ${since}`);
    assert.ok(Math.abs(pose.across) < 0.12 && Math.abs(pose.away) < 0.24 && Math.abs(pose.tilt) < 10 && Math.abs(pose.wide - 1) < 0.2, `${name} ${moment} ${since}`);
  }
});

test('each hand is on its key when it presses it', () => {
  const { handTyping, keyOfStroke, placeOnKeyboard } = load();
  for (let stroke = 2; stroke < 40; stroke++) {
    const { x, y } = handTyping(stroke % 2, stroke + 0.1, placeOnKeyboard), [keyX, keyY] = placeOnKeyboard(keyOfStroke(stroke));
    assert.ok(Math.abs(x - keyX) < 0.01 && Math.abs(y - keyY) < 0.1, `stroke ${stroke}`);
  }
});

test('he works while an agent does, and puts it away when there is none', () => {
  const rick = load();
  rick.run(1); assert.equal(rick.front(), ''); assert.equal(rick.isAtWork(), false);
  rick.known.sessions = [session()]; rick.run(1);
  assert.equal(rick.working.moment, 'work'); assert.match(rick.front(), /<rect/); assert.equal(rick.canvas.nextElementSibling.look, 'worn of-claude');
  rick.known.sessions = []; rick.run(1);
  assert.equal(rick.front(), ''); assert.equal(rick.isAtWork(), false);
});

test('called, with the island open or out of sight, he drops what he was doing', () => {
  for (const [stop, name] of [[rick => { rick.known.mood = 'drifting' }, 'called'], [rick => { rick.home.is = false }, 'open'], [rick => { rick.known.isHidden = true }, 'hidden']]) {
    const rick = load(); rick.known.sessions = [session()]; rick.run(1);
    stop(rick); rick.run(1);
    assert.equal(rick.front(), '', name); assert.equal(rick.isAtWork(), false, name);
  }
});

test('he calls when the agent asks and celebrates when it ends, only if the user wants it', () => {
  const rick = load(); rick.known.sessions = [session()]; rick.run(1);
  rick.known.sessions = [session({ asks: [1] })]; rick.run(1);
  assert.equal(rick.working.moment, 'ask'); assert.match(rick.front(), /#ffb02e/);
  rick.known.sessions = []; rick.known.AGENT_ENDED.forEach(tell => tell({ agent: 'claude' })); rick.run(0.8);
  assert.equal(rick.working.moment, 'done'); assert.match(rick.behind(), /<rect/);
  rick.run(4); assert.equal(rick.isAtWork(), false);
  const calm = load({ rick: { reacts: false } }); calm.known.sessions = [session({ asks: [1] })]; calm.run(1);
  assert.equal(calm.working.moment, 'wait');
  calm.known.sessions = []; calm.known.AGENT_ENDED.forEach(tell => tell({ agent: 'claude' })); calm.run(1);
  assert.equal(calm.isAtWork(), false);
});

test('the colours do not jump back after the party', () => {
  const rick = load(); rick.known.AGENT_ENDED.forEach(tell => tell({ agent: 'claude' })); rick.run(3);
  const { work } = rick.dressForWork(rick.STANDS()), turned = work.turned;
  rick.run(2);
  assert.ok(turned > 6 && Math.abs(rick.ballRest.turned - turned) < 0.01);
});

test('with nothing chosen he only reacts', () => {
  const rick = load({ rick: { works: 'none' } }); rick.known.sessions = [session()]; rick.run(1);
  assert.equal(rick.isAtWork(), false);
  rick.known.sessions = [session({ asks: [1] })]; rick.run(1);
  assert.match(rick.front(), /#ffb02e/);
});

test('one of another version is the usual one', () => {
  const rick = load({ rick: { works: 'toString' } }); rick.known.sessions = [session()]; rick.run(1);
  assert.match(rick.front(), /M-12\.6 12\.2/);
});

test('with a song he wears headphones and nods to the beat, and not with a video', () => {
  const rick = load(), away = () => rick.dressForWork(rick.STANDS()).pose.away;
  rick.play({ playing: true }); rick.known.levels([0, 0, 0, 0, 0]); rick.run(0.32);
  const quiet = away(); rick.known.levels([100, 0, 0, 0, 0]); rick.run(0.32);
  assert.ok(away() > quiet + 0.03); assert.match(rick.front(), /M-16\.6-1C/);
  rick.play({ playing: true, video: true }); rick.run(1);
  assert.equal(rick.front(), '');
  const without = load({ rick: { phones: false } }); without.play({ playing: true }); without.run(1);
  assert.equal(without.isAtWork(), false);
});

test('for less motion there is one still picture, and no party', () => {
  const rick = load({ less: true }); rick.known.sessions = [session()];
  const pictures = [0, 1].map(() => { rick.stillWork(); rick.dressForWork(rick.STANDS()); return rick.front() });
  assert.ok(pictures[0].length > 100); assert.equal(pictures[0], pictures[1]);
  rick.known.sessions = []; rick.known.AGENT_ENDED.forEach(tell => tell({ agent: 'claude' })); rick.stillWork(); rick.dressForWork(rick.STANDS());
  assert.equal(rick.front(), '');
});

test('the eyes go to the mouse when it is close, and to the work when it is not', () => {
  const rick = load(), work = { gaze: [0.8, 0.2], blink: 0 };
  assert.deepEqual([...rick.eyesAtWork({ blink: 0 }, work).gaze], [0.8, 0.2]);
  const near = load(); near.known.cfg.rick.eyes = false;
  assert.deepEqual({ ...near.eyesAtWork({ blink: 0 }, work) }, { blink: 0 });
});
