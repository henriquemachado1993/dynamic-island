const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const { readQuestion } = loadScripts(['quick-math.js'], {}, ['readQuestion']);
const PT = { decimal: ',', coin: 'BRL' }, EN = { decimal: '.', coin: 'USD' };
const plain = found => JSON.parse(JSON.stringify(found));
const worth = (text, ways = PT) => { const found = readQuestion(text, ways); return found?.value === undefined ? null : +found.value.toFixed(6) };

test('sums keep the usual order and percents mean what people mean', () => {
  for (const [text, value] of [['2+3*4', 14], ['(2 + 3) x 4', 20], ['1250 / 3', 416.666667], ['2^3^2', 512], ['-3 + 5', 2], ['2 * -3', -6], ['-2^2', -4], ['15% de 340', 51], ['15% of 340', 51], ['200 + 10%', 220], ['200 - 10%', 180], ['200 * 10%', 20], ['100 + 5 * 2', 110], ['10 = ', null], ['5 + 5 =', 10]])
    assert.equal(worth(text), value, text);
});

test('dots and commas follow the language', () => {
  assert.equal(worth('1.250,50 + 1'), 1251.5);
  assert.equal(worth('1.250 + 1'), 1251);
  assert.equal(worth('1.5 + 1'), 2.5);
  assert.equal(worth('1,250.50 + 1', EN), 1251.5);
  assert.equal(worth('1,250 + 1', EN), 1251);
  assert.equal(worth('1.250 + 1', EN), 2.25);
});

test('units change in both languages, and only into their own kind', () => {
  assert.equal(worth('5 km em milhas'), 3.106856);
  assert.equal(worth('5km to miles', EN), 3.106856);
  assert.equal(worth('180 c em f'), 356);
  assert.equal(worth('6 pés em cm'), 182.88);
  assert.equal(worth('10 in in cm', EN), 25.4);
  assert.equal(worth('90 min em horas'), 1.5);
  assert.equal(readQuestion('2 gb em mb', PT).unit, 'MB');
  assert.equal(readQuestion('5 km em kg', PT), null);
});

test('money says which rate it needs, and goes to the own coin when none is named', () => {
  for (const text of ['20 usd em reais', '20 dólares em real', 'US$ 20', '20 usd', '$20 em brl']) assert.deepEqual(plain(readQuestion(text, PT)), { coins: { amount: 20, from: 'USD', to: 'BRL' } }, text);
  assert.deepEqual(plain(readQuestion('R$ 100 em euros', PT)), { coins: { amount: 100, from: 'BRL', to: 'EUR' } });
  assert.equal(readQuestion('20 reais', PT), null);
});

test('what is not a question has no answer', () => {
  for (const text of ['oi', '42', '1/0', '2 +', '(2', '2 3', 'alert(1)', '15% de', '--']) assert.equal(readQuestion(text, PT), null, text);
});
