const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ opened = null, on = true, isCovered = false } = {}) {
  const sent = [], told = [], shown = [], cues = [];
  const known = {
    cfg: { rick: { on, mode: 'auto' } }, S: { covered: isCovered }, plainWord: word => word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''),
    lookOf: ({ name }) => ({ icon: name, what: 'Open', detail: '' }), tellOrder: (text, { name }) => told.push([text, name]), showHunch: (text, isSpoken, answer) => shown.push(answer), cueEars: what => cues.push(what), invoke: async (command, given) => { sent.push([command, { ...given }]); return opened }
  };
  return { ...loadScripts(['hunch-reader.js', 'opening-words.js'], known, ['nameToOpen', 'opensAtOnce']), sent, told, shown, cues };
}

test('the name is taken out of the ways people ask', () => {
  const { nameToOpen } = load();
  for (const [text, name] of Object.entries({
    'Abre o YouTube pra mim': 'youtube', 'Abri Counter-Strike 2.': 'counter-strike 2', 'Rike abri Counter-Strike 2': 'counter-strike 2', 'E aí, Rick, abre o Discord, por favor': 'discord', 'você pode abrir o Claude Desktop?': 'claude desktop', 'abra o programa Gamers Club': 'gamers club', 'inicia o jogo God of War Ragnarök agora': 'god of war ragnarok',
    'entra no Gmail': 'gmail', 'abre meu Spotify aí': 'spotify', 'abre a calculadora': 'calculadora', 'Open YouTube for me': 'youtube', 'can you open the app Discord please': 'discord', 'launch steam': 'steam', 'abre o site da Netflix': 'netflix', 'abre globo.com': 'globo.com'
  })) assert.equal(nameToOpen(text), name, text);
});

test('what is not a request to open one thing has no name', () => {
  const { nameToOpen } = load();
  for (const text of ['quais abas estão abertas?', 'abre o YouTube e toca Queen', 'open chrome and play music', 'toca Queen', 'o Discord abre sozinho', 'abre', '', `abre ${'muito '.repeat(20)}`]) assert.equal(nameToOpen(text), '', text);
});

test('what was opened is shown and told, and the AI is not asked', async () => {
  const discord = { name: 'program.open', input: { name: 'Discord' }, facts: { name: 'Discord' } }, { opensAtOnce, sent, told, shown, cues } = load({ opened: discord });
  assert.equal(await opensAtOnce('abre o discord pra mim', true), true);
  assert.deepEqual(sent, [['rick_open_at_once', { asked: 'discord', mode: 'auto' }]]);
  assert.deepEqual(told, [['abre o discord pra mim', 'program.open']]);
  assert.equal(shown[0].say, 'rick.opening Discord');
  assert.deepEqual(cues, []);
  const inGame = load({ opened: discord, isCovered: true });
  await inGame.opensAtOnce('abre o discord', true);
  assert.deepEqual(inGame.cues, ['done']);
});

test('a doubt goes on to the AI, and with Rick off nothing is looked for', async () => {
  const doubt = load(), off = load({ on: false });
  assert.equal(await doubt.opensAtOnce('abre o relatório de março'), false);
  assert.deepEqual([doubt.shown, doubt.told], [[], []]);
  assert.equal(await off.opensAtOnce('abre o discord'), false);
  assert.deepEqual(off.sent, []);
});
