const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');
const { forecastAt } = require('./sample-forecast.js');

const { skyOf, skyBetween, contrastOf } = loadScripts(['color-math.js', 'sky-colors.js'], { WHITE: [1, 1, 1] }, ['skyOf', 'skyBetween', 'contrastOf']);
const at = (hour, more) => skyOf(forecastAt(more), Date.UTC(2026, 11, 25) + hour * 3600000);
const CODES = [0, 1, 2, 3, 45, 48, 51, 61, 65, 73, 82, 95, 99];

test('all day long the sky changes little by little, also when the sun rises and sets', () => {
  for (const more of [{}, { degrees: 38 }, { code: 3 }, { sunrise: '04:40', sunset: '23:50' }]) for (let minute = 0; minute < 1440; minute++) {
    const [one, other] = [at(minute / 60, more), at((minute + 1) % 1440 / 60, more)];
    for (const part of ['sun', 'stars', 'thin', 'thick', 'mist']) assert.ok(Math.abs(one[part] - other[part]) < 0.03, `${part} at ${minute}`);
    for (const part of ['top', 'bottom']) one[part].forEach((v, i) => assert.ok(Math.abs(v - other[part][i]) < 0.03, `${part} at ${minute}`));
  }
});

test('one sky becomes another through all that is between', () => {
  const [clear, storm] = [at(12), at(22, { code: 95, degrees: 5 })], half = skyBetween(clear, storm, 0.5);
  assert.equal(half.rain, storm.rain / 2); assert.equal(half.sun, clear.sun / 2);
  assert.deepEqual([...skyBetween(clear, storm, 1).top].map(v => v.toFixed(6)), [...storm.top].map(v => v.toFixed(6)));
});

test('white reads on every sky, at any hour, weather and temperature', () => {
  for (const code of CODES) for (const degrees of [-20, 5, 20, 45]) for (let hour = 0; hour < 24; hour += 0.5) for (const color of [at(hour, { code, degrees }).top, at(hour, { code, degrees }).bottom]) assert.ok(contrastOf([1, 1, 1], color) >= 4.5, `${code} ${degrees} ${hour}`);
});

test('day, night, heat and rain do not look the same', () => {
  assert.ok(at(12).sun > 0.9 && at(12).stars === 0); assert.ok(at(0).stars > 0.9 && at(0).sun === 0);
  assert.ok(at(15, { degrees: 40 }).bottom[0] > at(15, { degrees: 15 }).bottom[0] + 0.1);
  assert.ok(at(12, { code: 65 }).rain > 0.9 && at(12, { code: 65 }).sun === 0);
});

test('where the sun does not rise for months, it is as dark or light as the forecast says', () => {
  const polar = { sunrise: '00:00', sunset: '00:00' };
  assert.equal(at(12, { ...polar, isDay: 0 }).sun, 0); assert.equal(at(12, { ...polar, isDay: 1 }).sun, 1);
});
