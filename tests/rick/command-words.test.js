const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const NOW = new Date(2026, 11, 23, 15);
const FakeDate = class extends Date { constructor(...given) { super(...(given.length ? given : [+NOW])) } static now() { return +NOW } };
function load(language = 'pt-BR', rick = { on: true }) {
  const known = {
    A: {}, V: {}, H: {}, N: {}, P: {}, S: {}, rickEars: null, values: {}, rings: {}, summary: {}, localStorage: {}, cfg: { lang: 'auto', rick }, navigator: { languages: [language] }, Date: FakeDate, document: { addEventListener() {} }, setInterval() {}, load: (name, usual) => usual, store() {}, invoke() {}, I: String, T: String,
    screens: [{ id: 'a', name: 'MSI G27', percent: 80 }, { id: 'b', name: 'LG', percent: 50 }], orderedTabs: () => [['now'], ['weather'], ['notes'], ['sys'], ['remind']]
  };
  return loadScripts(['i18n.js', 'pt.js', 'en.js', 'timers.js', 'reminder-words.js', 'quick-math.js', 'command-words.js'], known, ['readCommand', 'isNearly']);
}
const { readCommand, isNearly } = load();
const read = text => JSON.parse(JSON.stringify(readCommand(text)));
const at = (day, hours, minutes = 0) => +new Date(2026, 11, day, hours, minutes);

test('the order may be anywhere in the line, in Portuguese or English', () => {
  const tea = { name: 'timer.create', input: { seconds: 600, name: 'café' } };
  for (const text of ['timer 10 min café', 'café timer 10 min', '10 min timer café', 'Timer de 10 min para o café']) assert.deepEqual(read(text), tea, text);
  assert.deepEqual(read('timer 1h20'), { name: 'timer.create', input: { seconds: 4800, name: '' } });
  assert.deepEqual(read('timer for 10 min').input, { seconds: 600, name: '' });
});

test('a reminder is read in any order and keeps the words of the user', () => {
  const light = { name: 'reminder.create', input: { title: 'pagar a luz', at: at(24, 10), level: 'normal', repeat: '' } };
  for (const text of ['lembrar pagar a luz amanhã 10h', 'amanhã 10h lembrar pagar a luz', 'me lembra de pagar a luz amanhã 10h']) assert.deepEqual(read(text), light, text);
  assert.deepEqual(read('remind me to call Ana tomorrow 9am').input, { title: 'call Ana', at: at(24, 9), level: 'normal', repeat: '' });
  assert.equal(read('lembrar de pausar a música amanhã').input.title, 'pausar a música');
  assert.equal(read('lembrar comprar pão').input.at, null);
});

test('a note starts with its word, so a phrase that only has it is left alone', () => {
  assert.deepEqual(read('nota: ideia para o site'), { name: 'note.create', input: { text: 'ideia para o site' } });
  assert.equal(read('tirar nota boa'), null);
});

test('controls need nothing left over that was not understood', () => {
  const orders = {
    'volume 30': ['volume.set', { percent: 30 }], '30 som': ['volume.set', { percent: 30 }], 'brilho 40': ['brightness.set', { percent: 40 }], '40% brilho msi': ['brightness.set', { percent: 40, screen: 'a' }], 'pausar música': ['music.play', { on: false }], 'pausar o som': ['music.play', { on: false }],
    'próxima': ['music.next', {}], 'next song': ['music.next', {}], mudo: ['sound.mute', { on: true }], microfone: ['microphone.switch', {}], bloquear: ['screen.lock', {}], 'pomodoro 50 10': ['pomodoro.start', { work: 50, rest: 10 }], pomodoro: ['pomodoro.start', { work: 25, rest: 5 }]
  };
  for (const [text, [name, input]] of Object.entries(orders)) assert.deepEqual(read(text), { name, input }, text);
  for (const text of ['volume 300', 'volume 10 20', 'brilho 40 dell', 'pausar a reunião', 'não bloquear', 'qual a próxima reunião', 'pomodoro 0 5', 'abacaxi', '15% de 340', '']) assert.equal(read(text), null, text);
});

test('an incomplete order says what is missing', () => {
  for (const [text, needs] of Object.entries({ timer: 'timer', 'lembrar de': 'reminder', nota: 'note', volume: 'volume', brilho: 'brightness' })) assert.deepEqual(read(text), { needs }, text);
});

test('a small slip in the order is fixed and told, the words of the user never are', () => {
  assert.deepEqual(read('tiemr 10 min cafe'), { name: 'timer.create', input: { seconds: 600, name: 'cafe' }, fixed: 'timer' });
  assert.equal(read('volme 30').fixed, 'volume');
  assert.equal(read('lembar pagar luz').fixed, 'lembrar');
  assert.deepEqual(read('lembrar pagar a lus amnhã 10h').input, { title: 'pagar a lus', at: at(24, 10), level: 'normal', repeat: '' });
  assert.equal(read('lembrar treino amanhã de manhã').input.at, at(24, 9));
  assert.ok(isNearly('timr', 'timer') && isNearly('tiimer', 'timer') && !isNearly('tigre', 'timer'));
});

test('a tab opens by its name, in either language', () => {
  for (const [text, tab] of Object.entries({ clima: 'weather', 'abrir o clima': 'weather', 'open weather': 'weather', notas: 'notes', sistema: 'sys' })) assert.deepEqual(read(text), { name: 'tab.open', input: { tab } }, text);
});

test('a fact without a time is kept by Rick, and only when he is on', () => {
  assert.deepEqual(read('lembra que eu moro em Recife'), { name: 'memory.keep', input: { text: 'eu moro em Recife' } });
  assert.equal(read('lembra que amanhã 10h tem reunião').name, 'reminder.create');
  assert.equal(load('pt-BR', { on: false }).readCommand('lembra que eu moro em Recife').name, 'reminder.create');
});

test('an order said as a sentence is read like the short one', () => {
  for (const text of ['Cria um timer de 10 minutos', 'criar um timer de 10 minutos', 'set a timer for 10 minutes', 'Começa um timer de 10 min']) assert.deepEqual(read(text), { name: 'timer.create', input: { seconds: 600, name: '' } }, text);
  assert.equal(read('cria um timer de 10 minutos para o café').input.name, 'café');
  for (const text of ['Abaixe o volume para 15', 'abaixa o volume pra 15', 'aumenta o som para 15', 'Turn the volume down to 15', 'set the volume to 15']) assert.deepEqual(read(text), { name: 'volume.set', input: { percent: 15 } }, text);
  // How much to change is not how much to have.
  for (const text of ['aumenta o volume em 15', 'abaixa 15 o volume', 'turn the volume down by 15']) assert.equal(read(text), null, text);
  assert.equal(read('Pula essa música').name, 'music.next');
  for (const text of ['Anota aí, comprar pão, leite e café', 'anote aí: comprar pão, leite e café']) assert.equal(read(text).input.text, 'comprar pão, leite e café', text);
});

test('what is about a reminder that exists does not make another one', () => {
  for (const text of ['apaga o lembrete da academia', 'conclui o lembrete da luz', 'cancela o lembrete da reunião', 'marca o lembrete da luz como feito', 'muda o lembrete da luz para as 10h', 'quais meus lembretes de hoje', 'delete the gym reminder', 'what reminders do I have', 'me lembra daquele negócio', 'remind me about that thing']) assert.equal(read(text), null, text);
  for (const text of ['me lembra de apagar a luz amanhã às 9', 'lembrete de cancelar a academia', 'cria um lembrete de pagar a luz', 'remind me to delete the photos tomorrow']) assert.equal(read(text)?.name, 'reminder.create', text);
});

test('a way of doing things from now on is not a reminder', () => {
  for (const text of ['Guarda um lembrete para isso, sempre que precisar abrir algo, você já tem a receita ou tentar fazer de outra forma', 'lembra disso toda vez que eu pedir um jogo', 'reminder: whenever I ask for a game, try Steam']) assert.equal(read(text), null, text);
  assert.equal(read('me lembra amanhã às 9 de sempre que possível beber água')?.name, 'reminder.create');
});

test('a reminder from one hour to another keeps its end', () => {
  const { title, lasts } = read('me lembra de ir ao dentista amanhã das 15h às 16h30').input;
  assert.deepEqual([title, lasts], ['ir ao dentista', 90]);
});
