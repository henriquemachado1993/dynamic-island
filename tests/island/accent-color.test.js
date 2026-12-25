const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sourceScripts, readSource } = require('../load-scripts.js');
const { openThemes } = require('./open-themes.js');

const withColor = acc => openThemes({ acc, accfrom: 'own' });

test('the knob of a switch can be seen on every colour', () => {
  const knob = acc => withColor(acc).paints['--knob'];
  assert.equal(knob('#ffffff'), '#1a0f0a');
  assert.equal(knob('#ffd166'), '#1a0f0a');
  assert.equal(knob('#ff8a66'), '#fff');
  assert.match(readSource('style.css'), /\.tog\[aria-checked=true\]::after\{[^}]*background:var\(--knob/);
});

test('any colour can be typed, whole or short, and half a code changes nothing', () => {
  const { type, cfg, colorName, typedHex } = withColor('#ff8a66');
  assert.deepEqual(['#3AF', ' 33aaff ', '#33aa', 'blue!'].map(typedHex), ['#33aaff', '#33aaff', null, null]);
  type('#33aaf'); assert.equal(cfg.acc, '#ff8a66');
  type('#33aaff'); assert.equal(cfg.acc, '#33aaff');
  assert.equal(colorName(), 'settings.own_color');
});

test('a colour goes to the sliders and back the same', () => {
  const { toHex, fromHex, toMix, fromMix } = openThemes();
  for (const hex of ['#ff8a66', '#33aaff', '#6fd3c1', '#ffffff', '#000000', '#808080', '#d400ff']) assert.equal(toHex(fromMix(toMix(fromHex(hex)))), hex);
});

test('too dark to read on the ground, a colour is shown lighter, says so and is kept as it was picked', () => {
  const { type, cfg, A, paints, colorRow, lightOf, fromHex } = withColor('#ff8a66');
  A.mix('color');
  assert.match(colorRow(), /class="hint" hidden/);
  type('#000080');
  assert.ok(lightOf(fromHex(paints['--acc'])) >= 0.2);
  assert.equal(cfg.acc, '#000080');
  assert.match(colorRow(), /value="#000080"/);
  assert.doesNotMatch(colorRow(), /class="hint" hidden/);
});

test('from white the hue still changes the colour, and a ready one starts over', () => {
  const { slide, cfg, A, ranges, colorRow } = withColor('#ffffff');
  A.mix('color'); slide('mixhue', 210);
  assert.notEqual(cfg.acc, '#ffffff');
  assert.equal(Math.round(ranges.mixhue()), 210);
  assert.match(colorRow(), /data-do="mix:color" aria-pressed="true"/);
  A.color('#ffd166');
  assert.match(colorRow(), /data-do="color:#ffd166" aria-pressed="true"/);
  assert.match(colorRow(), /data-do="mix:color" aria-pressed="false"/);
  assert.equal(Math.round(ranges.mixhue()), 42);
});

test('its sliders have names of their own, so none moves something else', () => {
  const own = Object.keys(openThemes().ranges), others = sourceScripts.filter(file => !file.endsWith('/accent-color.js')).map(readSource).join('\n');
  assert.equal(own.length, 3);
  for (const name of own) assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`));
});

test('the colour of Windows goes along with it, and is offered once it is known', () => {
  const { A, cfg, paints, colorRow, windowsPaints } = openThemes();
  assert.doesNotMatch(colorRow(), /colorfrom:windows/);
  windowsPaints('#0078d7');
  assert.match(colorRow(), /colorfrom:windows" aria-pressed="false"/);
  assert.equal(cfg.acc, '#ff8a66');
  A.colorfrom('windows');
  assert.equal(cfg.acc, '#0078d7');
  windowsPaints('#ffb900');
  assert.deepEqual([cfg.acc, paints['--acc']], ['#ffb900', '#ffb900']);
  assert.match(colorRow(), /colorfrom:windows" aria-pressed="true"/);
});
