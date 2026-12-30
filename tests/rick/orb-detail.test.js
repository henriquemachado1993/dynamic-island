const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const load = (detail, devicePixelRatio = 1) => loadScripts(['orb-detail.js'], { cfg: { rick: { detail } }, devicePixelRatio }, ['pointsAcross', 'detailInUse']);
const across = (detail, ratio) => { const { seen, drawn, kept } = load(detail, ratio).pointsAcross({ clientWidth: 54 }); return [seen, drawn, kept] };

test('each detail takes its points for each one of the screen, on any screen', () => {
  assert.deepEqual(across('light'), [54, 54, 54]);
  assert.deepEqual(across('medium'), [54, 81, 81]);
  assert.deepEqual(across('high'), [54, 108, 108]);
  assert.deepEqual(across('finest'), [54, 216, 108]);
  assert.deepEqual(across('high', 2), [108, 216, 216]);
});

test('no more than two points across are joined into one at a time, or some would be skipped', () => {
  for (const detail of ['light', 'medium', 'high', 'finest']) for (const ratio of [1, 1.25, 1.5, 2]) {
    const [seen, drawn, kept] = across(detail, ratio);
    assert.ok(kept / seen <= 2.01 && [1, 2].includes(drawn / kept), `${detail} ${ratio}: ${drawn} to ${kept}`);
  }
});

test('one of another version is the usual one', () => {
  for (const detail of [undefined, 'ultra', 'toString']) assert.equal(load(detail).detailInUse(), 'high');
});
