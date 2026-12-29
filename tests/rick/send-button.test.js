const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ isReady = true, alone = false } = {}) {
  const line = { button: null, looks: [] }, entered = [];
  const element = act => ({ dataset: { do: act }, classList: { add: look => line.looks.push(look) }, set outerHTML(html) { line.button = element(html.match(/\[(\w+)/)[1]) } });
  const known = {
    P: {}, A: {}, question: '', tr: String, bt: (act, icon, name, look) => `[${act} ${look}]`, speakButton: () => '[rickears]', rickReady: () => isReady, answersAlone: () => alone, whyNot: read => read.reason, copyAnswer: () => entered.push(true),
    typedCommand: text => text.startsWith('timer') ? { needs: text === 'timer' ? 'time' : undefined, reason: text === 'timer off' ? 'no' : '' } : null, answerTo: text => /%/.test(text) ? { text: '36' } : null,
    view: { querySelector: query => query === '.ask-line [data-do=sendtyped]' && line.button.dataset.do !== 'sendtyped' ? null : line.button }
  };
  line.button = element('rickears');
  const page = loadScripts(['send-button.js'], known, ['talkOrSend', 'swapSendButton', 'type: text => { question = text }']);
  return { ...page, line, entered, A: known.A, shown: text => { page.type(text); page.swapSendButton(); return line.button.dataset.do } };
}

test('with something to send the microphone becomes an arrow, and comes back when it is empty', () => {
  const { shown, line, type, talkOrSend } = load();
  for (const [text, act] of [['', 'rickears'], ['oi', 'sendtyped'], ['oi, Rick', 'sendtyped'], ['  ', 'rickears']]) assert.equal(shown(text), act, text);
  assert.deepEqual(line.looks, ['arrives']);
  type('oi'); assert.match(talkOrSend(), /sendtyped/);
});

test('an order is sent when it can be done, and a sum keeps the microphone', () => {
  const { shown } = load();
  for (const [text, act] of [['timer 10', 'sendtyped'], ['timer', 'rickears'], ['timer off', 'rickears'], ['15% de 240', 'rickears']]) assert.equal(shown(text), act, text);
});

test('without any AI there is no arrow for what nobody would answer', () => {
  assert.equal(load({ isReady: false }).shown('oi'), 'rickears');
  assert.equal(load({ isReady: false, alone: true }).shown('abre o youtube'), 'sendtyped');
});

test('the arrow does what Enter does', () => {
  const { A, entered } = load(); A.sendtyped();
  assert.equal(entered.length, 1);
});
