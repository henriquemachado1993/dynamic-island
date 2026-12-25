const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const VERDICTS = ['allow', 'deny', 'always', 'terminal'];
/* a request on screen, with `tall` pixels to read where 100 fit */
function cardOf(id, tall = 50) {
  const box = { scrollHeight: tall, clientHeight: Math.min(tall, 100), scrollTop: 0 }, more = {}, buttons = VERDICTS.map(verdict => ({ dataset: { do: `ask:${id},${verdict}` }, disabled: verdict === 'allow' || verdict === 'always' }));
  const card = { dataset: { asking: String(id) }, box, more, buttons, querySelector: wanted => wanted === '.ask-text' ? box : more, querySelectorAll: () => buttons };
  box.matches = () => true; box.closest = () => card;
  return card;
}
function load() {
  const answered = [], clock = { now: 10000 }, screen = { cards: [] };
  let scrolled;
  const known = { A: {}, APPROVALS: ['allow', 'always'], tr: (key, blanks) => key + (blanks ? ' ' + blanks.n : ''), getComputedStyle: () => ({ lineHeight: '20px' }), Date: { now: () => clock.now }, lessMotion: { matches: true },
    view: { querySelectorAll: () => screen.cards }, document: { addEventListener: (name, hear) => { scrolled = hear } }, answerAgent: (id, verdict) => answered.push([id, verdict]) };
  const { guardAsks } = loadScripts(['ask-guard.js'], known, ['guardAsks']);
  return { answered, answer: known.A.ask, show(...cards) { screen.cards = cards; guardAsks() }, pass(ms) { clock.now += ms }, scrollTo(card, top) { card.box.scrollTop = top; scrolled({ target: card.box }) } };
}

test('a double click does not answer the request that took the place of the first', () => {
  const { answered, answer, show, pass } = load();
  show(cardOf(1)); pass(1000); answer('1,allow');
  show(cardOf(2)); pass(220);
  for (const verdict of VERDICTS) answer('2,' + verdict);
  assert.deepEqual(answered, [[1, 'allow']]);
  pass(600); answer('2,deny');
  assert.deepEqual(answered.at(-1), [2, 'deny']);
});

test('with several on screen, the ones that move up wait again', () => {
  const { answered, answer, show, pass } = load(), second = cardOf(2);
  show(cardOf(1), second); pass(1000); answer('1,allow');
  show(second); pass(220); answer('2,allow');
  assert.deepEqual(answered, [[1, 'allow']]);
});

test('what does not fit is allowed only after its end was seen, and can be refused before', () => {
  const { answered, answer, show, pass, scrollTo } = load(), card = cardOf(1, 280), [allow, deny, always] = card.buttons;
  show(card); pass(1000);
  assert.deepEqual([allow.disabled, !!deny.disabled, always.disabled, card.more.hidden, card.more.textContent], [true, false, true, false, 'ask.more_lines 9']);
  answer('1,allow'); answer('1,always');
  assert.deepEqual(answered, []);
  scrollTo(card, 80); assert.equal(allow.disabled, true);
  scrollTo(card, 180); scrollTo(card, 0);
  assert.deepEqual([allow.disabled, always.disabled, card.more.hidden], [false, false, true]);
  answer('1,allow');
  assert.deepEqual(answered, [[1, 'allow']]);
});

test('one that is not on screen is never answered', () => {
  const { answered, answer, show, pass } = load();
  show(cardOf(1)); pass(1000); show(); pass(1000); answer('1,deny');
  assert.deepEqual(answered, []);
});

test('why a button is locked is a tip of the island, and leaves with the lock', () => {
  const { show, scrollTo } = load(), card = cardOf(1, 300);
  show(card);
  assert.equal(card.buttons[0].dataset.tip, 'ask.read_first');
  assert.equal(card.buttons[0].title, undefined);
  scrollTo(card, 200);
  assert.equal(card.buttons[0].dataset.tip, undefined);
});
