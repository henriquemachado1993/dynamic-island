const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeCollection, loadScripts } = require('../load-scripts.js');

const settled = () => new Promise(resolve => setTimeout(resolve, 5));
/* `felt` is what the small model says of any text */
function load({ felt = null, hunch = 'e5', mode = 'auto', ready = true, chats = [] } = {}) {
  const sent = [], asked = [], told = [], spoken = [];
  const known = {
    collection: fakeCollection,
    threadToEnd() {}, cfg: { lang: 'pt', rick: { on: true, hunch, mode }, chats: { on: true, muted: [] }, theme: 'dark', agents: [] }, navigator: { languages: ['pt-BR'] }, S: {}, A: { tstop(id) { known.timers = known.timers.filter(timer => timer.id !== id) } }, sys: { volume: 40, battery: 80 }, screens: [{ percent: 95 }], timers: [], rickTalk: null, question: '',
    P: {}, V: {}, H: {}, N: {}, values: {}, rings: {}, summary: {}, localStorage: {}, document: { addEventListener() {} }, load: (name, usual) => usual, store() {}, I: String, T: String, draw() {}, esc: String, setInterval() {}, modeInUse: () => mode, rickReady: () => ready, rickBusy: () => known.isBusy?.() ?? false, foldLater() {}, dropRickNotice() {}, whyNot: () => '', hintEars: text => told.push(text), sayAtOnce: (text, say) => told.push(say), apply() {}, themeKey: () => 'theme', themeName: String, THEMES: { dark: {}, light: {}, forest: {} },
    orderedTabs: () => ['now', 'weather', 'notes', 'github'].map(tab => [tab]), hm: () => '15:00', now: () => 'quarta', heardChats: () => chats, chatsOn: () => true, seenMessages: new Set(), mindsInUse: () => [{ id: 'claude' }], mindName: String, BRAND_NAMES: { whatsapp: 'WhatsApp' }, tellOrder: (text, order) => told.push(order), tellAloud: talk => spoken.push(talk.told.say), askRick: text => asked.push(text),
    ISLAND_ACTIONS: new Proxy({}, { get: (_, name) => ({ icon: name, says: input => [name, JSON.stringify(input)], run: input => { sent.push([name, input]); return () => {} } }) }),
    invoke: async (command, given) => { if (command === 'rick_hunch') return felt && { is_sure: true, score: 0.98, ...felt }; sent.push([command, given]) }
  };
  const loaded = loadScripts(['i18n.js', 'pt.js', 'en.js', 'timers.js', 'quick-math.js', 'hunch-reader.js', 'island-facts.js', 'hunch-answers.js', 'hunch.js', 'earlier-talks.js', 'opening-words.js', 'search-words.js', 'opening-names.js', 'screen-words.js'].filter(file => file !== 'timers.js'), { ...known, parseTimer: text => { const found = text.match(/(\d+) min/); return found && { seconds: found[1] * 60, name: '' } }, nameOf: timer => timer.name, leftOf: timer => timer.left, saveTimers() {}, get timers() { return known.timers }, set timers(value) { known.timers = value } }, ['askHereFirst', 'HUNCH_ANSWERS', 'isDoubtful', 'plainSentence', 'dayAsked: undefined', 'talk: () => rickTalk', 'setTalk: value => { rickTalk = value }', 'cfg'].filter(name => !name.startsWith('dayAsked')));
  return { ...loaded, known, sent, asked, told, spoken };
}

test('what it is sure of is done here, and the AI is not asked', async () => {
  const rick = load({ felt: { intent: 'volume.up' } });
  await rick.askHereFirst('deixa mais alto');
  assert.deepEqual(JSON.parse(JSON.stringify(rick.sent)), [['volume.set', { percent: 50 }]]);
  assert.deepEqual(rick.asked, []); assert.equal(rick.talk().told.by, '', 'no AI answered');
});

test('a doubt, no model and the modes that ask before each step go to the AI', async () => {
  for (const given of [{ felt: { intent: 'volume.up', is_sure: false } }, { felt: null }, { felt: { intent: 'ai' } }, { felt: { intent: 'reminder.create' } }, { felt: { intent: 'volume.up' }, hunch: '' }, { felt: { intent: 'volume.up' }, mode: 'manual' }, { felt: { intent: 'volume.up' }, mode: 'plan' }]) {
    const rick = load(given); await rick.askHereFirst('deixa mais alto');
    assert.deepEqual(rick.asked, ['deixa mais alto'], JSON.stringify(given)); assert.deepEqual(rick.sent, []);
  }
});

test('two requests in one, and a complaint that could mean both ways, are doubts', () => {
  const { isDoubtful, plainSentence } = load(), doubts = (intent, text) => isDoubtful(intent, plainSentence(text));
  assert.ok(doubts('music.pause', 'pausa a música e tranca a tela')); assert.ok(doubts('timer.create', 'timer de 10 minutos e me lembra do bolo'));
  assert.ok(doubts('volume.down', 'tá baixinho demais isso')); assert.ok(doubts('volume.up', 'que som alto'));
  assert.ok(doubts('weather.look', 'bota Curitiba na lista do clima')); assert.ok(doubts('github.look', 'open the PR 133')); assert.ok(!doubts('weather.look', 'vai chover amanhã?'));
  assert.ok(!doubts('volume.down', 'abaixa, tá muito alto')); assert.ok(!doubts('volume.up', 'aumenta o volume'));
});

test('a value that was not said is not made up', async () => {
  for (const [intent, text] of [['volume.set', 'coloca o volume no lugar'], ['timer.create', 'bota um timer'], ['tab.open', 'abre a aba'], ['timer.cancel', 'cancela o timer']]) {
    const rick = load({ felt: { intent } }); await rick.askHereFirst(text);
    assert.deepEqual(rick.asked, [text], intent);
  }
});

test('the messages are told by first name, and neither who nor what reaches the AI', async () => {
  const chats = [{ sender: 'Ana Souza', app: 'whatsapp', text: 'vai jogar hoje?' }], who = load({ felt: { intent: 'messages.look' }, chats }), what = load({ felt: { intent: 'messages.read' }, chats });
  await who.askHereFirst('quem falou comigo', true); await what.askHereFirst('o que ela disse', true);
  assert.deepEqual(who.spoken, ['Ana, no WhatsApp.']); assert.deepEqual(what.spoken, ['Ana: vai jogar hoje?']);
  for (const { told, asked } of [who, what]) { assert.doesNotMatch(JSON.stringify(told), /Ana|jogar/); assert.deepEqual(asked, []) }
});

test('what answers a question of his goes to the same conversation', async () => {
  const rick = load({ felt: { intent: 'volume.up' } });
  rick.setTalk({ told: { say: 'Qual deles?' }, doneAt: Date.now() });
  await rick.askHereFirst('o mais alto');
  assert.deepEqual(rick.asked, ['o mais alto']);
});

test('the messages of who did not write are not changed for the ones of another', async () => {
  const rick = load({ felt: { intent: 'messages.read' }, chats: [{ sender: 'Ana Souza', app: 'whatsapp', text: 'vai jogar hoje?' }] });
  await rick.askHereFirst('O que a Carla disse?', true);
  assert.deepEqual(rick.asked, ['O que a Carla disse?']); assert.deepEqual(rick.spoken, []);
});

test('a measure that breaks, or is stopped, does not leave him thinking', async () => {
  for (const [answer, says] of [[() => { throw new Error('no card') }, /medir/], [talk => { talk().isStopped = true; return 'late' }, /./]]) {
    const rick = load({ felt: { intent: 'system.look' } });
    rick.known.isBusy = () => rick.talk()?.stage === 'thinking';
    rick.HUNCH_ANSWERS['system.look'] = async (words, { thinks }) => { thinks(); return answer(rick.talk) };
    await rick.askHereFirst('como está o processador');
    assert.equal(rick.talk().stage, 'done'); assert.match(rick.talk().told.say, says); assert.notEqual(rick.talk().told.say, 'late'); assert.deepEqual(rick.asked, []);
  }
});

test('without any AI it still answers, and says so only for the rest', async () => {
  const here = load({ felt: { intent: 'battery.look' }, ready: false }), rest = load({ ready: false });
  await here.askHereFirst('bateria'); await rest.askHereFirst('conte uma história'); await settled();
  assert.match(here.talk().told.say, /80%/); assert.equal(rest.told.length, 1); assert.deepEqual(rest.asked, []);
});
