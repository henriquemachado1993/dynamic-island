const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

/* a piece of the page: `data` are its data attributes, and what it is asked to animate is kept in `moved` */
function piece(more = {}) {
  const made = { dataset: {}, style: {}, offsetTop: 0, offsetWidth: 0, textContent: '', moved: [], classList: { add() {} }, after() {}, remove() {}, animate(frames) { made.moved.push(frames); return {} }, ...more };
  return made;
}
const page = ({ words, line, steps = [], bars = [] }) => ({
  querySelector: wanted => (wanted.startsWith('.words') ? words : line) ?? null, querySelectorAll: wanted => wanted === '[data-step]' ? steps : bars, contains: () => true
});
function load({ less = false } = {}) {
  const timers = [], known = { matchMedia: () => ({ matches: less }), setTimeout: (act, ms, ...given) => { timers.push({ ms, run: () => act(...given) }); return timers.length }, clearTimeout: id => { if (id) timers[id - 1] = null }, fit() { known.fitted = true }, view: { contains: () => true } };
  return { known, timers, ...loadScripts(['redraw-moves.js'], known, ['holdMoves', 'moveOn', 'keepRoom']) };
}

test('a step that ended rises from where it was, a new one arrives, and one that stayed does not move', () => {
  const { holdMoves, moveOn } = load(), step = (name, offsetTop) => piece({ dataset: { step: name }, offsetTop });
  const before = holdMoves(page({ steps: [step('a', 0), step('b', 27)] })), [same, risen, fresh] = [step('a', 0), step('b', 7), step('c', 54)];
  moveOn(page({ steps: [same, risen, fresh] }), before);
  assert.equal(same.moved.length, 0);
  assert.equal(risen.moved[0][0].translate, '0 20px');
  assert.equal(fresh.moved[0][0].opacity, 0);
});

test('the bar of the plan grows from what it was, and not between two conversations', () => {
  const { holdMoves, moveOn } = load(), bar = (name, offsetWidth) => piece({ dataset: { bar: name }, offsetWidth });
  const before = holdMoves(page({ bars: [bar('s1', 0)] })), [grown, other] = [bar('s1', 59), bar('s2', 90)];
  moveOn(page({ bars: [grown, other] }), before);
  assert.deepEqual({ ...grown.moved[0][0] }, { width: '0px' });
  assert.equal(other.moved.length, 0);
});

test('words move only when they changed', () => {
  const { holdMoves, moveOn } = load(), say = textContent => piece({ textContent }), before = holdMoves(page({ words: say('Editing a') }));
  const [same, others] = [say('Editing a'), say('Edited a')];
  moveOn(page({ words: same }), before); moveOn(page({ words: others }), before);
  assert.deepEqual([same.moved.length, others.moved.length], [0, 1]);
});

test('shorter words keep the island open for a while, and longer ones open it at once', () => {
  const { known, timers, holdMoves, keepRoom } = load(), before = holdMoves(page({ line: piece({ offsetWidth: 250 }) }));
  const longer = piece({ offsetWidth: 300 }), shorter = piece({ offsetWidth: 120 });
  keepRoom(page({ line: longer }), before);
  assert.deepEqual([longer.style.minWidth, timers.length], [undefined, 0]);
  keepRoom(page({ line: shorter }), before);
  assert.equal(shorter.style.minWidth, '250px');
  timers[0].run();
  assert.deepEqual([shorter.style.minWidth, known.fitted], ['', true]);
});

test('for who asked for less motion nothing moves', () => {
  const { holdMoves, moveOn, keepRoom } = load({ less: true }), line = piece({ offsetWidth: 120 }), root = page({ line, words: piece({ textContent: 'b' }) });
  const before = holdMoves(root);
  keepRoom(root, before); moveOn(root, before);
  assert.deepEqual([before, line.style.minWidth, line.moved.length], [null, undefined, 0]);
});
