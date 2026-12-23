const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync } = require('node:fs');
const { SOURCE, readSource, loadScripts } = require('./load-scripts.js');

const NAMES = ['colorName', 'colorRow', 'typedHex', 'toHex', 'fromHex', 'toMix', 'fromMix', 'lightOf', 'paintAccent'];
function load(acc = '#ff8a66') {
  const style = {}, heard = {}, cfg = { acc }, S = {}, A = {}, ranges = {};
  const known = {
    cfg, S, A, ranges, view: null, tr: String, store() {}, apply() {}, paintTone() {}, line: (label, control) => control, rng: part => `[${part}]`,
    document: { documentElement: { style: { setProperty: (name, value) => { style[name] = value } } }, addEventListener: (type, act) => { heard[type] = act } }
  };
  const type = value => heard.input({ target: { dataset: { text: 'color' }, value } });
  const slide = (part, value) => heard.input({ target: { dataset: { in: part }, value: String(value) } });
  return { cfg, S, A, style, ranges, type, slide, ...loadScripts(['accent-color.js'], known, NAMES) };
}

test('the knob of a switch can be seen on every colour', () => {
  const knob = acc => { const { paintAccent, style } = load(acc); paintAccent(); return style['--knob'] };
  assert.equal(knob('#ffffff'), '#1a0f0a');
  assert.equal(knob('#ffd166'), '#1a0f0a');
  assert.equal(knob('#ff8a66'), '#fff');
  assert.match(readSource('style.css'), /\.tog\[aria-checked=true\]::after\{[^}]*background:var\(--knob/);
});

test('any colour can be typed, whole or short, and half a code changes nothing', () => {
  const { type, cfg, colorName, typedHex } = load();
  assert.deepEqual(['#3AF', ' 33aaff ', '#33aa', 'blue!'].map(typedHex), ['#33aaff', '#33aaff', null, null]);
  type('#33aaf'); assert.equal(cfg.acc, '#ff8a66');
  type('#33aaff'); assert.equal(cfg.acc, '#33aaff');
  assert.equal(colorName(), 'settings.own_color');
});

test('a colour goes to the sliders and back the same', () => {
  const { toHex, fromHex, toMix, fromMix } = load();
  for (const hex of ['#ff8a66', '#33aaff', '#6fd3c1', '#ffffff', '#000000', '#808080', '#d400ff']) assert.equal(toHex(fromMix(toMix(fromHex(hex)))), hex);
});

test('too dark to read on black, it is lightened and says so', () => {
  const { type, cfg, S, colorRow, lightOf, fromHex } = load();
  S.mixing = true;
  assert.match(colorRow(), /class="hint" hidden/);
  type('#000080');
  assert.ok(lightOf(fromHex(cfg.acc)) >= 0.2);
  assert.match(colorRow(), /value="#000080"/);
  assert.doesNotMatch(colorRow(), /class="hint" hidden/);
});

test('from white the hue still changes the colour, and a ready one starts over', () => {
  const { slide, cfg, A, ranges, colorRow } = load('#ffffff');
  slide('mixhue', 210);
  assert.notEqual(cfg.acc, '#ffffff');
  assert.equal(Math.round(ranges.mixhue()), 210);
  assert.match(colorRow(), /data-do="mixcolor" aria-pressed="true"/);
  A.color('#ffd166');
  assert.match(colorRow(), /data-do="color:#ffd166" aria-pressed="true"/);
  assert.equal(Math.round(ranges.mixhue()), 42);
});

test('its sliders have names of their own, so none moves something else', () => {
  const own = Object.keys(load().ranges), others = readdirSync(SOURCE).filter(file => file.endsWith('.js') && file !== 'accent-color.js').map(readSource).join('\n');
  assert.equal(own.length, 3);
  for (const name of own) assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`));
});
