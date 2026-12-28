const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeCollection, loadScripts } = require('../load-scripts.js');

const plain = value => JSON.parse(JSON.stringify(value));
function load({ clicked = null, sees = true } = {}) {
  const sent = [], told = [], shown = [], opened = [];
  const known = {
    collection: fakeCollection, orderedTabs: () => [['notes'], ['sys']], LANGUAGES: { pt: { 'tab.notes': 'Notas', 'tab.sys': 'Sistema' } }, whyNot: () => '', draw() {}, ISLAND_ACTIONS: { 'tab.open': { run: ({ tab }) => opened.push(tab) } }, cfg: { rick: { on: true, sees, mode: 'auto' } }, S: {}, plainWord: word => word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), tr: String, isAnsweringRick: () => false,
    lookOf: () => ({ icon: 'window', what: 'Click', detail: '' }), tellOrder: (text, order) => told.push(order), showHunch: (text, isSpoken, answer) => shown.push(answer), cueEars() {}, invoke: async (command, given) => { sent.push([command, plain(given)]); return clicked }
  };
  return { ...loadScripts(['hunch-reader.js', 'opening-words.js', 'search-words.js', 'opening-names.js', 'screen-words.js'], known, ['pointedAt', 'clicksAtOnce', 'openingAsked']), opened, sent, told, shown };
}

test('what is pointed at is read from the words', () => {
  const { pointedAt } = load(), of = text => { const found = pointedAt(text); return found && [found.what, found.name || found.order || '']; };
  for (const [text, wanted] of Object.entries({
    'Abre o segundo vídeo': ['video', 2], 'Rick, clica no primeiro vídeo.': ['video', 1], 'toca o último vídeo pra mim': ['video', -1], 'play the third video': ['video', 3], 'dá play no primeiro vídeo': ['video', 1],
    'clica em Inscrições': ['any', 'inscricoes'], 'clica no botão Pular': ['any', 'pular'], 'click on Settings': ['any', 'settings'], 'aperta o botão de tela cheia': ['any', 'tela cheia'],
    'vai para a aba do Gmail': ['tab', 'gmail'], 'go to the GitHub tab': ['tab', 'github'], volta: ['back', ''], 'volta a página': ['back', ''], 'go back': ['back', '']
  })) assert.deepEqual(plain(of(text)), wanted, text);
});

test('what is not about the screen is left alone', () => {
  const { pointedAt } = load();
  for (const text of ['toca Queen', 'volta a música', 'abre o YouTube', 'que vídeo é esse?', 'clica em Início e abre o Discord', 'abre a aba', '']) assert.equal(pointedAt(text), null, text);
});

test('a click is shown, and the AI does not hear what was written there', async () => {
  const { clicksAtOnce, sent, told, shown } = load({ clicked: { name: 'screen.click', input: { name: 'Secret title' }, facts: { name: 'Secret title' } } });
  assert.equal(await clicksAtOnce('abre o segundo vídeo', false), true);
  assert.deepEqual(sent, [['rick_click_at_once', { pointedAt: { what: 'video', name: '', order: 2 }, mode: 'auto' }]]);
  assert.doesNotMatch(JSON.stringify(told), /Secret/);
  assert.equal(shown.length, 1);
});

test('with his eyes closed nothing is looked at, and a song is only looked for', async () => {
  const off = load({ sees: false });
  assert.equal(await off.clicksAtOnce('abre o segundo vídeo'), false);
  assert.deepEqual(off.sent, []);
  assert.equal(off.openingAsked('toca Queen no YouTube').plays, undefined);
  assert.equal(load().openingAsked('toca Queen no YouTube').plays, true);
  assert.equal(load().openingAsked('procura Queen no YouTube').plays, undefined);
});

test('a tab of the island comes before one of the browser, even with his eyes closed', async () => {
  const rick = load({ sees: false });
  assert.equal(await rick.clicksAtOnce('vai para a aba do sistema'), true);
  assert.deepEqual([rick.opened, rick.sent], [['sys'], []]);
  const browser = load();
  await browser.clicksAtOnce('vai para a aba do Gmail');
  assert.deepEqual([browser.opened, browser.sent.length], [[], 1]);
});
