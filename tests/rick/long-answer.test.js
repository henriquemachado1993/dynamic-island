const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load(more) {
  const said = [], known = {
    A: {}, tr: key => key, esc: text => String(text).replace(/</g, '&lt;'), draw() {}, rickEars: {}, rickTalk: { told: { say: 'ok', more } }, maySpeak: () => true, languageOfAnswer: () => 'pt-BR',
    sayAloud: async text => { said.push(text); known.whenSaid?.() }, cutRick: () => known.stop(), spokenWords: text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(Boolean)
  };
  const loaded = loadScripts(['long-answer.js'], known, ['amountIn', 'sharesOf', 'breathsOf', 'readMore', 'asksToRead', 'moreOf', 'stop: () => { readingOf = null }']);
  known.stop = loaded.stop;
  return { ...loaded, known, said, plain: value => JSON.parse(JSON.stringify(value)) };
}
const rows = values => values.map((value, i) => ({ name: 'n' + i, value }));

test('an amount is read in the way of each language, and anything else is not an amount', () => {
  const { amountIn, plain } = load();
  for (const [text, amount, unit] of [['R$ 1.250,40', 1250.4, 'R$'], ['$1,250.40', 1250.4, '$'], ['1.250', 1250, ''], ['12,5%', 12.5, '%'], ['1.234.567', 1234567, ''], ['7 compras', 7, 'compras']]) assert.deepEqual(plain(amountIn(text)), { amount, unit }, text);
  for (const text of ['', 'none', '10:30', '24/12/2026']) assert.equal(amountIn(text), null, text);
});

test('bars compare amounts of one kind, and the line that adds them up has none', () => {
  const { sharesOf, plain } = load(), of = values => plain(sharesOf(rows(values)));
  assert.deepEqual(of(['R$ 50,00', 'R$ 20,00', 'R$ 25,00', 'R$ 95,00']), { shares: [1, 0.4, 0.5], hasTotal: true });
  assert.deepEqual(of(['R$ 9,00', 'R$ 4,00', 'R$ 13,00']), { shares: [], hasTotal: true });
  for (const values of [['10', '20'], ['R$ 1', '2%', 'R$ 3'], ['a', 'b', 'c'], ['-1', '2', '3'], ['R$ 6.000', 'R$ 3.850', 'R$ 200', 'R$ 2.150']]) assert.deepEqual(of(values).shares, [], values.join());
});

test('it is read in pieces, and stopping leaves the others unsaid', async () => {
  const long = Array.from({ length: 30 }, (_, i) => `This is the sentence number ${i} of a long answer.`).join(' ');
  const { readMore, breathsOf, said, known } = load({ show: long, rows: [{ name: 'Rent', value: 'R$ 2' }] });
  assert.ok(breathsOf({ show: long, rows: [] }).length > 2);
  await readMore();
  assert.equal(said.join(' '), 'Rent: R$ 2. ' + long);
  said.length = 0; known.whenSaid = known.stop;
  await readMore();
  assert.equal(said.length, 1);
});

test('asking to hear it only counts when there is something to read', () => {
  assert.ok(load({ show: 'text', rows: [] }).asksToRead('Lê tudo'));
  assert.ok(!load({ show: 'text', rows: [] }).asksToRead('Lê tudo do arquivo'));
  assert.ok(!load({ show: '', rows: [] }).asksToRead('Lê tudo'));
  assert.equal(load().moreOf({ say: 'ok' }), '');
});

test('a last line that is not a number leaves the list without bars, and is still shown', () => {
  const { sharesOf } = load(), row = value => ({ name: 'x', value });
  assert.deepEqual(JSON.parse(JSON.stringify(sharesOf([row('10'), row('20'), row('waits')]))), { shares: [], hasTotal: false });
});
