const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadScripts } = require('../load-scripts.js');

function load() {
  const bars = Array.from({ length: 5 }, () => ({ style: {} })), known = { sys: { media: { playing: true } }, listen() {}, document: { querySelectorAll: () => [{ children: bars }] } };
  return { ...loadScripts(['sound-bars.js'], known, ['SOUND_BARS', 'eq', 'moveSoundBars', 'barHeight']), heights: () => bars.map(({ style }) => +(1 - 2 * parseFloat(style.clipPath.slice(6)) / 100).toFixed(2)) };
}

test('there is one bar for each range that Rust hears, and none is repeated', () => {
  const { SOUND_BARS, eq } = load(), rust = readFileSync(join(__dirname, '../../src-tauri/src/audio.rs'), 'utf8');
  assert.equal(+rust.match(/const RANGES: usize = (\d+)/)[1], SOUND_BARS.length);
  assert.deepEqual([...SOUND_BARS].map(([range]) => range).sort(), [0, 1, 2, 3, 4]);
  assert.equal(eq().match(/<i>/g).length, SOUND_BARS.length);
});

test('they are dots in silence, a wave when loud, and the beat moves the middle', () => {
  const { moveSoundBars, heights } = load();
  moveSoundBars([0, 0, 0, 0, 0]);
  assert.deepEqual(heights(), [0.19, 0.19, 0.19, 0.19, 0.19]);
  moveSoundBars([100, 100, 100, 100, 100]);
  const [a, b, c, d, e] = heights();
  assert.ok(a < b && b < c && c > d && d > e && c === 1);
  moveSoundBars([100, 0, 0, 0, 0]);
  assert.deepEqual(heights(), [0.19, 0.19, 1, 0.19, 0.19]);
});
