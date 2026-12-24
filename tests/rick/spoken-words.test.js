const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const plainWord = word => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const { cleanSpeech, onlyCalled, spokenAnswer, permitsByName } = loadScripts(['spoken-words.js'], { plainWord }, ['cleanSpeech', 'onlyCalled', 'spokenAnswer', 'permitsByName']);

test('his name at the start is not part of the request', () => {
  const heard = { 'E aí, Hrique, quanto tem de bateria?': 'Quanto tem de bateria?', 'Hey Rick, open YouTube.': 'Open YouTube', 'Rick abre o Spotify': 'Abre o Spotify', 'Volume 30.': 'Volume 30', 'Rico comprou pão': 'Rico comprou pão', 'Liga pro Rick amanhã': 'Liga pro Rick amanhã' };
  for (const [text, wanted] of Object.entries(heard)) assert.equal(cleanSpeech(text), wanted, text);
  assert.ok(onlyCalled('E aí, Rick?') && onlyCalled('Rick.'));
  assert.ok(!onlyCalled('') && !onlyCalled('Volume 30') && !onlyCalled('...'));
});

test('another alphabet comes back to ours, or is not understood', () => {
  assert.equal(cleanSpeech('Опен Ютуб.'), 'Open yutub');
  for (const text of ['', ' . ', '播放音乐', 'Παύση']) assert.equal(cleanSpeech(text), '', text);
});

test('an answer is only an answer when nothing else was said', () => {
  for (const text of ['Sim', 'Pode fazer.', 'Isso mesmo!', 'Yes', 'Go ahead', 'Permitir.', 'Sim, permitir', 'Autorizo', 'Fazer', 'Allow it']) assert.equal(spokenAnswer(text), 'yes', text);
  for (const text of ['Não.', 'Não, deixa pra lá.', 'Cancela', 'Never mind', "Don't", 'Não permitir', 'Don’t allow']) assert.equal(spokenAnswer(text), 'no', text);
  for (const text of ['Sim, e apaga o resto', 'Não esquece de ligar', 'Pode ser amanhã', 'Simone', '']) assert.equal(spokenAnswer(text), '', text);
});

test('leave given by name needs both the name and the word', () => {
  for (const text of ['Rick, permitir.', 'Ei, Hrique, autorizo', 'Hey Rick, allow it']) assert.ok(permitsByName(text), text);
  for (const text of ['Permitir', 'Rick', 'Rick, ok', 'Rick, não permitir', 'Rick, permitir e apagar tudo', '']) assert.ok(!permitsByName(text), text);
});
