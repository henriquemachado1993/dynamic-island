const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
const TABLE = { date: '2026-12-22', rates: { USD: 1.1, BRL: 5.5 } };
function load({ answer = async () => ({ ok: true, json: async () => TABLE }), kept = null } = {}) {
  const swaps = { count: 0 }, events = {}, asked = [], copied = [], place = { innerHTML: '' };
  const known = {
    A: {}, TAB_SHOWN: { now() {} }, document: { addEventListener: (event, act) => { events[event] = act } }, view: { querySelector: () => place }, fit() {}, edges() {}, locale: () => 'pt-BR', load: () => kept, store() {}, console: { error() {} }, flash() {}, commandBox: () => '', doTyped: () => false, rickOffer: () => '', giveToRick: () => false, swapSendButton: () => { swaps.count++ }, swaps,
    tr: (key, blanks) => key + (blanks?.rate ?? ''), esc: text => text.replace(/</g, '&lt;'), bt: String, dateText: () => '22/12', fetch: async address => { asked.push(address); return answer() }, invoke: async (command, given) => { copied.push(given.text) }
  };
  const { emptyAskLine } = loadScripts(['quick-math.js', 'quick-answer.js'], known, ['askLine', 'emptyAskLine']);
  const target = { dataset: { text: 'question' } };
  return { ...known, emptyAskLine, asked, copied, place, type: value => events.input({ target: { ...target, value } }), enter: () => events.keydown({ key: 'Enter', target }) };
}

test('nothing goes to the internet for a sum, or before the money is fully typed', () => {
  const { type, asked, place } = load();
  for (const text of ['15% de 340', '5 km em milhas', '20', '20 us']) type(text);
  assert.deepEqual(asked, []);
  type('15% de 340');
  assert.match(place.innerHTML, /<b>51<\/b>/);
});

test('money asks for the whole table once, without saying what for', async () => {
  const { type, asked, place } = load();
  type('20 usd em reais'); type('30 usd em reais'); await tick(); await tick();
  assert.deepEqual(asked, ['https://api.frankfurter.dev/v1/latest?base=EUR']);
  assert.match(place.innerHTML, /R\$\s150,00/);
});

test('an old table still answers without internet, and with none it says so', async () => {
  const failing = async () => { throw Error('offline') };
  const old = load({ answer: failing, kept: { at: 0, date: '2026-12-01', rates: { EUR: 1, ...TABLE.rates } } });
  old.type('10 usd'); await tick(); await tick();
  assert.match(old.place.innerHTML, /R\$\s50,00/);
  const none = load({ answer: failing });
  none.type('10 usd'); await tick(); await tick(); none.type('11 usd');
  assert.match(none.place.innerHTML, /common\.offline/);
  assert.equal(none.asked.length, 1);
});

test('Enter copies the answer, and only then says it did not understand', async () => {
  const { type, enter, copied, place } = load();
  type('200 + 10%'); enter(); await tick();
  assert.deepEqual(copied, ['220']);
  type('abacaxi');
  assert.equal(place.innerHTML, '');
  enter(); await tick();
  assert.match(place.innerHTML, /answer\.unknown/);
});

test('once sent, the line is empty and nothing of what was typed stays around it', () => {
  const { type, place, emptyAskLine, swaps } = load();
  place.blur = () => {};
  type('15% de 340'); assert.match(place.innerHTML, /51/);
  const before = swaps.count; emptyAskLine();
  assert.deepEqual([place.innerHTML, place.value, swaps.count], ['', '', before + 1]);
});
