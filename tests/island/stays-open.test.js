const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load() {
  const S = { exp: 'hub', keys: true, rec: false }, closed = [], sent = [];
  const known = { S, draw() {}, close() { closed.push(S.lost); S.exp = null }, invoke: (command, given) => sent.push([command, { ...given }]) };
  return { S, closed, sent, ...loadScripts(['stays-open.js'], known, ['HOLDS_OPEN', 'isHeldOpen', 'closeForOther', 'loseKeys']) };
}

test('a click elsewhere closes the island, and the keyboard stays with who has it', () => {
  const { S, closed, closeForOther } = load();
  closeForOther();
  assert.deepEqual(closed, [true]);
  assert.deepEqual([S.exp, S.lost], [null, false]);
});

test('with a form that needs what is in another window, it waits open', () => {
  const { S, closed, sent, HOLDS_OPEN, isHeldOpen, closeForOther, loseKeys } = load();
  let isFilling = true;
  HOLDS_OPEN.push(() => false, () => isFilling);
  closeForOther(); loseKeys();
  assert.deepEqual(closed, []);
  // Opened by the shortcut, it gives the keyboard away without closing.
  assert.equal(S.keys, false);
  assert.deepEqual(sent, [['focusable', { on: false, back: false }]]);
  isFilling = false;
  closeForOther();
  assert.equal(closed.length, 1);
  isFilling = true;
  assert.equal(isHeldOpen(), false);
});

test('without a form, losing the keyboard closes it', () => {
  const { closed, loseKeys } = load();
  loseKeys();
  assert.deepEqual(closed, [true]);
});
