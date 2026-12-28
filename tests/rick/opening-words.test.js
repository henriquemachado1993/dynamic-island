const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeCollection, loadScripts } = require('../load-scripts.js');

const plain = value => JSON.parse(JSON.stringify(value));
/* `opened` is what Rust opens, and `here` the name it knows of each thing */
function load({ opened = null, on = true, learns = true, isCovered = false, here = {}, isAnswering = false } = {}) {
  const sent = [], told = [], shown = [], cues = [];
  const known = {
    collection: fakeCollection, cfg: { rick: { on, learns, mode: 'auto' } }, S: { covered: isCovered }, plainWord: word => word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''),
    isAnsweringRick: () => isAnswering, lookOf: ({ name }) => ({ icon: name, what: 'Open', detail: '' }), tellOrder: (text, { name }) => told.push([text, name]), showHunch: (text, isSpoken, answer) => shown.push(answer), cueEars: what => cues.push(what),
    invoke: async (command, given) => { sent.push([command, plain(given)]); return command === 'rick_opens_what' ? here[given.asked] ?? null : opened }
  };
  return { ...loadScripts(['hunch-reader.js', 'opening-words.js', 'search-words.js', 'opening-names.js'], known, ['nameToOpen', 'openingAsked', 'opensAtOnce', 'nameTaught', 'learnFromOpening', 'namesTaught', 'teachName']), sent, told, shown, cues };
}
const discord = { name: 'program.open', input: { name: 'Discord' }, facts: { name: 'Discord' } };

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

test('a browser asked for by name goes apart, and is not part of the name', () => {
  const { openingAsked } = load();
  assert.deepEqual(plain(openingAsked('abre o YouTube no Google Chrome')), { name: 'youtube', browser: 'chrome' });
  assert.deepEqual(plain(openingAsked('open gmail in edge please')), { name: 'gmail', browser: 'edge' });
  assert.deepEqual(plain(openingAsked('abre o Google Chrome')), { name: 'google chrome', browser: '' });
  assert.deepEqual(plain(openingAsked('procura Queen no YouTube no Edge')), { words: 'Queen', place: 'youtube', browser: 'edge' });
});

test('what to look for keeps the letters of the user, wherever the place is said', () => {
  const { openingAsked } = load();
  for (const [text, words, place] of [
    ['Procura vídeo do Adrenaline no YouTube', 'vídeo do Adrenaline', 'youtube'], ['toca Queen no Spotify pra mim', 'Queen', 'spotify'], ['Rick, pesquisa pão de queijo fácil no Google.', 'pão de queijo fácil', 'google'], ['search for lo-fi on YouTube', 'lo-fi', 'youtube'],
    ['abre o YouTube e procura bolo de cenoura', 'bolo de cenoura', 'youtube'], ['procura fone no ouvido no Mercado Livre', 'fone no ouvido', 'mercado livre'], ['procura no YouTube por São João', '', 'YouTube por São João']
  ]) assert.deepEqual(plain(openingAsked(text)), { words, place, browser: '' }, text);
  for (const text of ['toca a próxima música no Spotify', 'toca uma música', 'play the next song on Spotify', 'procura o contrato', 'ver as notificações no GitHub', 'acha o erro no GitHub', 'procura meus PRs no GitHub', 'search my repos on GitHub', 'bota pra tocar no YouTube']) assert.equal(openingAsked(text), null, text);
});

test('what was opened is shown and told, and the AI is not asked', async () => {
  const { opensAtOnce, sent, told, shown, cues } = load({ opened: discord });
  assert.equal(await opensAtOnce('abre o discord pra mim', true), true);
  assert.deepEqual(sent, [['rick_open_at_once', { opening: { name: 'discord', browser: '' }, taught: [], mode: 'auto' }]]);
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

test('a name the user tells is kept once it is known what it opens, and then works alone', async () => {
  const rick = load({ here: { 'counter-strike 2': 'Counter-Strike 2' } });
  assert.equal(await rick.opensAtOnce('Quando eu disser "CS", abre o Counter-Strike 2'), true);
  assert.deepEqual(plain(rick.namesTaught()), [{ name: 'cs', opens: 'Counter-Strike 2', isTold: true }]);
  assert.equal(rick.openingAsked('CS')?.name, 'cs');
  rick.shown[0].acts[0].undo();
  assert.deepEqual(plain(rick.namesTaught()), []);
  assert.equal(await rick.opensAtOnce('quando eu disser xis, abre o que não existe'), false);
  assert.deepEqual(plain(rick.nameTaught('when I say work, open Trello')), { name: 'work', opens: 'trello' });
  for (const text of ['quando eu disser bom dia, abre o Spotify e toca Queen', 'quando eu cheguei, abri a porta']) assert.equal(rick.nameTaught(text), null, text);
});

test('a name said alone does not take the answer to a question of his', () => {
  const rick = load({ isAnswering: true });
  rick.teachName('cs', 'Counter-Strike 2', true);
  assert.equal(rick.openingAsked('cs'), null);
});

const answered = (text, given = {}) => ({ text, acts: [{ what: 'Open' }], opened: ['Counter-Strike 2'], told: { say: 'Pronto', fail: null, refused: false }, ...given });
test('what the AI found out is learned, shown and can be undone', () => {
  const { learnFromOpening, namesTaught, openingAsked } = load(), talk = answered('abre o joguinho de tiro');
  learnFromOpening(talk);
  assert.deepEqual(plain(namesTaught()), [{ name: 'joguinho de tiro', opens: 'Counter-Strike 2', isTold: false }]);
  assert.match(talk.acts[1].what, /opens\.learned/);
  assert.equal(openingAsked('joguinho de tiro'), null, 'learned, it needs the verb');
  talk.acts[1].undo();
  assert.deepEqual(plain(namesTaught()), []);
});

test('the answer to which one it is teaches the name that was asked first', () => {
  const { learnFromOpening, namesTaught } = load();
  learnFromOpening(answered('abre o joguinho', { acts: [], opened: undefined, told: { say: 'Qual deles?', fail: null, refused: false } }));
  learnFromOpening(answered('o da Valve'));
  assert.deepEqual(plain(namesTaught()), [{ name: 'joguinho', opens: 'Counter-Strike 2', isTold: false }]);
});

test('what changes each time, was refused or did more than open teaches nothing', () => {
  const { learnFromOpening, namesTaught } = load(), off = load({ learns: false });
  for (const talk of [answered('abre o último jogo'), answered('abre aquele jogo'), answered('open that game'), answered('abre o counter strike 2'), answered('que horas são'), answered('abre o joguinho', { told: { say: '', refused: true } }), answered('abre o joguinho', { acts: [{}, {}] }), answered('abre o joguinho', { opened: undefined })]) learnFromOpening(talk);
  off.learnFromOpening(answered('abre o joguinho'));
  assert.deepEqual([plain(namesTaught()), plain(off.namesTaught())], [[], []]);
});
