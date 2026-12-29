const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeCollection, loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load({ exp = 'hub', takes = true, isVoiceHere = true, isFree = false } = {}) {
  const sent = [], notices = [], heard = {}, later = [], folds = [], undos = [], aloud = [], clock = { now: 1e12 }; let finish;
  const known = {
    collection: fakeCollection, APPROVALS: ["allow", "always"], alwaysText: ({ place }) => place,
    RICK_PARTS: {},
    WHEN_CLOSED: [], isl: { matches: () => false, addEventListener: (event, act) => { known.rolls = act } }, SCROLLING: '.x', localTime: time => new Date(time).toISOString().slice(0, 16), pastDayName: String, pastDeed: String, pastTalks: null, readPast: async () => { known.pastRead = true }, typing: () => !!known.isTyping, isAtWindow: true, focused: [], typeIn: name => known.focused.push(name), close() { known.S.exp = null }, clearTimeout() {}, rickEars: null, rickVoice: { is_here: isVoiceHere }, ballPlace: () => '[ball]', askLine: (before, after) => `[ask]${after}`, closeEars() {},
    asksForId: name => /^(ids?|.*(_id|Id)s?)$/.test(name), A: {}, N: {}, V: {}, RANK: {}, SENT_AWAY: {}, waiting: [], S: { exp, note: null }, cfg: { rick: { on: true, mode: 'auto', minds: [{ id: 'claude', on: true, model: '' }], leaves: false } }, BRAND_NAMES: { claude: 'Claude' }, view: null, question: '', document: { addEventListener() {}, hasFocus: () => known.isAtWindow },
    listen: (event, act) => { heard[event] = act }, draw() {}, readRadios: async () => {}, next() { known.S.note = null }, nowForRick: () => '2026-12-23T15:00', memoriesToTell: () => [], pastChoice: () => ({ is_on: true, days: 30 }), keepLearned: ({ learned }) => known.learned.push(...learned ?? []), learned: [], connectionsToTell: () => [], lookAtConnection: id => known.lookedAgain.push(id), lookedAgain: [], instructionsToTell: () => ({ text: 'be brief', is_only_here: false, routines: [] }), maySpeak: () => !!known.isHeard, languageOfAnswer: () => 'pt-BR', sayAloud: async text => { aloud.push(text) }, cutRick() {}, spokenWords: text => text.toLowerCase().split(/[^a-zê]+/).filter(Boolean), takesAnswer: () => takes, isFree: () => isFree, freeLeftText: () => '42 min', hub: () => '', bt: String, I: String,
    plainWord: text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), flash: (kind, ms) => notices.push(kind), lookOf: ({ input: { text } }) => ({ icon: 'note', what: 'Note', detail: text, whole: text === 'page' ? [{ text: '<b>all</b>' }] : [], rows: [] }), computerAct: ({ undo }) => ({ icon: 'file', what: 'Moved', detail: '', undo: undo && (() => undos.shift()) }), checkForRick: () => '', doForRick: async () => ({ result: 'done' }),
    tellWhatComes: async () => known.knows ?? true, earsLine: () => '', earsText: () => 'listening', tellAloud: ({ told }) => aloud.push(told.say), askAloud() {}, breakSilence() {}, setTimeout: (act, wait) => { (/foldTimer|isRickUsed/.test(act) ? folds : later).push(act); return 0 }, Date: class extends Date { static now() { return clock.now } }, invoke: (command, given) => { sent.push([command, given]); return command === 'rick_ask' ? new Promise(done => { finish = done }) : Promise.resolve() }, mindTests: {}, P: {}, oneDecimal: String, brandLogo: String
  };
  const loaded = loadScripts(['rick-minds.js', 'long-answer.js', 'rick-talk.js', 'earlier-talks.js', 'forget-talk.js', 'told-orders.js', 'hunch-reader.js', 'hunch.js', 'opening-words.js', 'search-words.js', 'opening-names.js', 'screen-words.js', 'rick-view.js', 'send-button.js', 'answered-where.js', 'rick-shown.js', 'rick-thread.js'], known, ['setEars: value => { rickEars = value }', 'askRick', 'rickBusy', 'asksToForget', 'tellOrder', 'wakeRick', 'setOwnWords: words => { rickTalk.ownWords = words }']);
  return { ...known, ...loaded, sent, notices, later, fold: () => folds.pop()?.(), folds, known, undos, clock, aloud, hear: told => heard.rick(told), finish: told => finish({ say: '', by: 'claude', refused: false, fail: null, ...told }), replies: () => sent.filter(([command]) => command === 'rick_reply').map(([, given]) => ({ ...given })) };
}
const question = { kind: 'ask', ticket: 5, details: { items: [{ name: 'note.create', input: { text: '<all of it>' } }], is_deleting: false, has_read_outside: false } };

test('a request goes out once, with the AIs in use', async () => {
  const { askRick, sent } = load();
  askRick('oi'); askRick('again'); await tick();
  const asked = sent.filter(([command]) => command === 'rick_ask');
  assert.equal(asked.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(asked[0][1].request.choices)), [{ id: 'claude', model: '' }]);
});

test('a request given up before it goes out never does', async () => {
  const { askRick, rickBusy, A, sent } = load();
  askRick('write it'); A.rickstop(); await tick();
  assert.ok(!sent.some(([command]) => command === 'rick_ask'));
  assert.equal(rickBusy(), false);
});

test('a question shows all of what would be done, starts locked, and takes one answer', async () => {
  const { askRick, hear, V, A, S, replies } = load();
  askRick('write it'); await tick(); S.exp = 'hub';
  await hear(question);
  assert.equal(S.exp, 'rick');
  assert.match(V['x-rick'](), /&lt;all of it>/);
  assert.match(V['x-rick'](), /rickanswer:5,allow" disabled/);
  A.rickanswer('4,allow');
  assert.deepEqual(replies(), []);
  A.rickanswer('5,allow'); A.rickanswer('5,allow');
  assert.deepEqual(replies(), [{ ticket: 5, value: true }]);
});

test('after reading a text the question warns about hidden orders', async () => {
  const { askRick, hear, V } = load();
  askRick('x'); await tick(); await hear(question);
  assert.doesNotMatch(V['x-rick'](), /rick\.suspect/);
  await hear({ ...question, details: { ...question.details, has_read_outside: true } });
  assert.match(V['x-rick'](), /rick\.suspect/);
});

test('without limits, an open lock is there from the request to the answer, and only then', async () => {
  const { askRick, hear, finish, V, S } = load({ isFree: true }), lock = /class="free-mark"[^>]*data-tip-left="42 min"/;
  S.exp = 'rick'; assert.match(V['x-rick'](), lock);
  askRick('x'); await tick(); assert.match(V['x-rick'](), lock);
  await hear(question); assert.match(V['x-rick'](), lock);
  finish({ say: 'ok' }); await tick(); assert.match(V['x-rick'](), lock);
  const calm = load(); calm.askRick('x'); await tick(); assert.doesNotMatch(calm.V['x-rick'](), /free-mark/);
});

test('a click too early, or before reading it all, answers nothing', async () => {
  const { askRick, hear, A, replies } = load({ takes: false });
  askRick('x'); await tick(); await hear(question);
  A.rickanswer('5,allow');
  assert.deepEqual(replies(), []);
});

test('closing the island leaves the question as a notice, and sending that away is a no', async () => {
  const { askRick, hear, WHEN_CLOSED, SENT_AWAY, notices, replies } = load();
  askRick('x'); await tick();
  WHEN_CLOSED.forEach(tell => tell());
  assert.deepEqual(notices, []);
  await hear(question); WHEN_CLOSED.forEach(tell => tell());
  assert.deepEqual(notices, ['rickask']);
  SENT_AWAY.rickask(); SENT_AWAY.rickask();
  assert.deepEqual(replies(), [{ ticket: 5, value: false }]);
});

test('a question that expired leaves the screen', async () => {
  const { askRick, hear, V } = load();
  askRick('x'); await tick(); await hear(question); await hear({ kind: 'closed', ticket: 5 });
  assert.doesNotMatch(V['x-rick'](), /rickanswer/);
});

test('an AI that did it and said nothing still gets a word', async () => {
  const { askRick, S, finish, V } = load();
  askRick('x'); await tick(); S.exp = 'rick';
  finish({ say: '' }); await tick();
  assert.match(V['x-rick'](), /rick\.done/);
});

test('closed meanwhile, he answers with a notice', async () => {
  const { askRick, S, finish, notices, N, rickBusy } = load();
  askRick('x'); await tick(); S.exp = null;
  finish({ say: 'Done <now>' }); await tick();
  assert.deepEqual(notices, ['rickdone']);
  assert.ok(N.rickdone().join().includes('Done &lt;now>'));
  assert.equal(rickBusy(), false);
});

test('asking again takes away the notice of the last answer', async () => {
  const { askRick, S, finish } = load();
  askRick('x'); await tick(); S.exp = null;
  finish({ say: 'Done' }); await tick();
  S.note = { k: 'rickdone' };
  askRick('y');
  assert.equal(S.note, null);
});

test('what was done to the computer shows with undo, and says when it could not be taken back', async () => {
  const { askRick, hear, V, A, S, undos } = load();
  askRick('x'); await tick(); S.exp = 'rick';
  for (const undo of [1, 2, null]) await hear({ kind: 'did', details: { undo } });
  assert.equal(V['x-rick']().match(/rickundo:/g).length, 2);
  undos.push(Promise.resolve(false), Promise.resolve(true));
  await A.rickundo(0); await A.rickundo(1);
  assert.match(V['x-rick'](), /rick\.stuck[\s\S]*rick\.undone/);
  assert.doesNotMatch(V['x-rick'](), /rickundo:/);
});

const turningOff = { kind: 'ask', ticket: 8, details: { items: [{ name: 'computer.shutdown', input: {} }], is_deleting: false, has_read_outside: false, starts_in: 10 } };
test('without questions the computer waits, showing the seconds, before it turns off', async () => {
  const { askRick, hear, V, later, clock, replies } = load();
  askRick('x'); await tick(); await hear(turningOff); await tick();
  assert.match(V['x-rick'](), /rick\.shuts_down_in 10/);
  clock.now += 4000; later.pop()();
  assert.match(V['x-rick'](), /rick\.shuts_down_in 6/);
  assert.deepEqual(replies(), []);
  clock.now += 6000; later.pop()();
  assert.deepEqual(replies(), [{ ticket: 8, value: true }]);
});

test('a no during the countdown leaves the computer on', async () => {
  const { askRick, hear, A, later, clock, replies } = load();
  askRick('x'); await tick(); await hear(turningOff); await tick();
  A.rickanswer('8,deny');
  clock.now += 20000; later.pop()();
  assert.deepEqual(replies(), [{ ticket: 8, value: false }]);
});

test('he answers aloud only when he was spoken to', async () => {
  const { askRick, finish, aloud } = load();
  askRick('typed'); await tick(); finish({ say: 'one' }); await tick();
  assert.deepEqual(aloud, []);
  askRick('spoken', true); await tick(); finish({ say: '2 < 3' }); await tick();
  assert.deepEqual(aloud, ['2 < 3']);
});

test('once answered he leaves the screen by himself, and the last answer comes back with its undo', async () => {
  const { askRick, hear, finish, fold, S, A, V, clock, known } = load();
  askRick('x'); await tick(); await hear({ kind: 'did', details: { undo: 1 } });
  finish({ say: 'Moved' }); await tick();
  assert.equal(S.exp, 'rick');
  known.isl.matches = () => true; fold();
  assert.equal(S.exp, 'rick', 'the mouse is over it');
  known.isl.matches = () => false; fold();
  assert.equal(S.exp, null);
  A.rickears = () => { A.seerick() };
  await A.rickball();
  assert.match(V['x-rick'](), /rickundo:0/);
});

test('a question, a request going on and a failure never leave by themselves', async () => {
  const { askRick, hear, finish, folds, S, A } = load();
  askRick('x'); await tick(); await hear(question);
  A.seerick(); folds.pop()();
  assert.equal(S.exp, 'rick');
  A.rickanswer('5,deny'); finish({ fail: 'signed_out' }); await tick();
  folds.pop()();
  assert.equal(S.exp, 'rick');
});

test('without the voice on this computer, his ball opens the line to type', async () => {
  const { A, V, S, WHEN_CLOSED } = load({ exp: null, isVoiceHere: false });
  await A.rickball();
  assert.equal(S.exp, 'rick');
  assert.match(V['x-rick'](), /\[ask]/);
  WHEN_CLOSED.forEach(tell => tell());
  assert.doesNotMatch(V['x-rick'](), /\[ask]/);
});

test('the instructions go with the request', async () => {
  const { askRick, sent } = load();
  askRick('x'); await tick();
  assert.equal(sent.find(([command]) => command === 'rick_ask')[1].request.instructions.text, 'be brief');
});

test('a long answer is shown whole, escaped, and stays until it is closed', async () => {
  const { askRick, finish, folds, S, V } = load();
  askRick('x'); await tick(); S.exp = 'rick';
  finish({ say: 'You have 20 left.', more: { show: 'First <b>\nsecond', rows: [{ name: 'In', value: '<i>50' }] } }); await tick();
  assert.match(V['x-rick'](), /You have 20 left[^]*&lt;i>50[^]*First &lt;b>\nsecond/);
  assert.doesNotMatch(V['x-rick'](), /rickread/, 'nobody is there to hear it');
  folds.pop()();
  assert.equal(S.exp, 'rick');
});

test('what was looked at in another system is said, and one that changed is read again', async () => {
  const { askRick, hear, finish, S, V, lookedAgain } = load();
  askRick('x'); await tick(); S.exp = 'rick';
  for (const connection of ['Bank', 'Bank', '<Home>']) await hear({ kind: 'looked', details: { connection } });
  finish({ say: 'ok', changed: ['c1'] }); await tick();
  assert.match(V['x-rick'](), /looked_at Bank, &lt;Home>/);
  assert.deepEqual(lookedAgain, ['c1']);
});

test('deleting in another system never promises an undo, and counts each record', async () => {
  const { askRick, hear, V } = load();
  askRick('x'); await tick();
  await hear({ kind: 'ask', ticket: 5, details: { items: [{ name: 'connection.use', input: { text: '' }, facts: { rows: [{ name: 'ids' }, { name: 'ids' }, { name: 'note' }] } }], is_deleting: true } });
  assert.match(V['x-rick'](), /connect\.no_undo/);
  assert.doesNotMatch(V['x-rick'](), /rick\.delete_hint/);
  assert.match(V['x-rick'](), /rick\.delete_items 2/);
});

test('who answered is named only when another one took the place of the main, never on a failure', async () => {
  const { askRick, finish, V } = load();
  for (const [told, isNamed] of [[{ say: 'a' }, false], [{ say: 'a', by: 'codex' }, true], [{ fail: 'limit' }, false]]) {
    askRick('x'); await tick(); finish(told); await tick();
    assert.equal(/rick\.by /.test(V['x-rick']()), isNamed, JSON.stringify(told));
  }
});

test('what was said too late to join a request becomes the next one', async () => {
  const rick = load({ exp: 'rick' });
  const asked = () => rick.sent.filter(([command]) => command === 'rick_ask').map(([, { request }]) => request.text);
  const first = rick.askRick('lower the volume', true); await tick();
  rick.finish({ say: 'ok', unheard: 'and open Spotify' }); await tick();
  assert.deepEqual(asked(), ['lower the volume', 'and open Spotify']);
  rick.finish({ say: 'done' }); await first;
  assert.deepEqual(rick.aloud, ['done']);
});

test('the text of a file is all there before it is allowed, and never as a part of the page', async () => {
  const { askRick, hear, V } = load({ exp: 'rick' });
  askRick('x'); await tick();
  hear({ ...question, details: { ...question.details, items: [{ name: 'file.create', input: { text: 'page' } }] } });
  assert.match(V['x-rick'](), /<pre class="rick-whole ">&lt;b>all&lt;\/b><\/pre>/);
});

test('a script asks with words and a button of its own', async () => {
  const { askRick, hear, V, A, replies } = load({ exp: 'rick' });
  askRick('x'); await tick();
  await hear({ ...question, details: { ...question.details, is_running: true } });
  assert.match(V['x-rick'](), /rick\.may_run[\s\S]*rick\.run_hint[\s\S]*>rick\.run_it</);
  A.rickanswer('5,allow');
  assert.deepEqual(replies(), [{ ticket: 5, value: true }]);
});

test('the first answer of another AI says why it took over, and the next ones only who answered', async () => {
  const { askRick, finish, V } = load({ exp: 'rick' });
  askRick('x'); await tick(); finish({ say: 'a', by: 'codex', instead_of: { id: 'claude', fail: 'limit' } }); await tick();
  assert.match(V['x-rick'](), /rick\.takes_over_limit Claude codex/);
  assert.doesNotMatch(V['x-rick'](), /rick\.by /);
  askRick('y'); await tick(); finish({ say: 'a', by: 'codex', instead_of: null }); await tick();
  assert.match(V['x-rick'](), /rick\.by codex/);
});

test('the conversation is forgotten only when the whole phrase asks for it', () => {
  const { asksToForget } = load();
  for (const text of ['Esquece essa conversa', 'esquece nossa conversa.', 'forget this conversation', 'Recomeçar a conversa', 'Nova conversa', 'new chat']) assert.ok(asksToForget(text), text);
  for (const text of ['nova conversa com a Ana amanhã', 'esquece', 'conversa', 'new note', 'abre a conversa da Ana']) assert.ok(!asksToForget(text), text);
});

test('forgetting goes to no AI, and the next request waits until it is done', async () => {
  const { askRick, V, sent } = load({ exp: 'rick' });
  await askRick('esquece essa conversa');
  assert.match(V['x-rick'](), /rick\.talk_forgotten/);
  askRick('y'); await tick();
  assert.deepEqual(sent.map(([command]) => command), ['rick_forget_talk', 'rick_ask']);
});

test('an order done without an AI is told to Rick, and the text of a note is not', () => {
  const { tellOrder, sent, known } = load();
  tellOrder('timer 20 min café', { name: 'timer.create', input: { seconds: 1200, name: 'café' } });
  tellOrder('nota segredo', { name: 'note.create', input: { text: 'segredo' } });
  const [command, { order }] = sent[0];
  assert.deepEqual([command, order.words, order.main.id], ['rick_tell_order', 'timer 20 min café', 'claude']);
  assert.doesNotMatch(JSON.stringify(sent[1]), /segredo/);
  known.cfg.rick.minds = [];
  tellOrder('volume 30', { name: 'volume.set', input: { percent: 30 } });
  assert.equal(sent.length, 2);
});

test('all the AIs in use are told when one is opened ahead, because the main one may be resting', () => {
  const { wakeRick, sent, known } = load();
  known.cfg.rick.minds.push({ id: 'codex', on: true, model: '' });
  wakeRick();
  const { choices, mayLeave } = sent.find(([command]) => command === 'rick_wake')[1];
  assert.deepEqual([choices.map(({ id }) => id).join(), mayLeave], ['claude,codex', false]);
});

test('what he noticed about the user is kept and never shown', async () => {
  const { askRick, finish, V, learned } = load({ exp: 'rick' });
  askRick('I moved to Recife'); await tick(); finish({ say: 'Nice', learned: [{ text: 'Lives in Recife', replaces: '' }] }); await tick();
  assert.deepEqual(learned.map(({ text }) => text), ['Lives in Recife']);
  assert.doesNotMatch(V['x-rick'](), /Lives in Recife/);
});

test('an AI that was closed for being full opens ahead again at once', async () => {
  const { askRick, finish, wakeRick, sent } = load();
  const woken = () => sent.filter(([command]) => command === 'rick_wake').length;
  wakeRick();
  for (const [is_asleep, times] of [[false, 1], [true, 2]]) { askRick('x'); await tick(); finish({ say: 'a', is_asleep }); await tick(); wakeRick(); assert.equal(woken(), times) }
});

const answered = async (told, given = {}, isSpoken = false) => {
  const rick = load({ exp: 'rick', ...given });
  rick.askRick('x', isSpoken); await tick(); rick.finish(told); await tick();
  return { ...rick, page: () => rick.V['x-rick']() };
};

test('a failure names the AI, and offers to try again and to choose another', async () => {
  const { page, A, sent } = await answered({ fail: 'limit' });
  assert.match(page(), /rick\.fail_limit Claude[^]*"rickagain"[^]*"ricksettings"/);
  A.rickagain(); await tick();
  assert.deepEqual(sent.filter(([command]) => command === 'rick_ask').map(([, { request }]) => request.text), ['x', 'x']);
});

test('after something was done, a failure does not offer to do it all again', async () => {
  const { askRick, hear, finish, V, A, sent } = load({ exp: 'rick' });
  askRick('x'); await tick(); await hear({ kind: 'did', details: { undo: 1 } });
  finish({ fail: 'offline' }); await tick();
  assert.doesNotMatch(V['x-rick'](), /rickagain/);
  A.rickagain(); await tick();
  assert.equal(sent.filter(([command]) => command === 'rick_ask').length, 1);
});

test('an answer can always be closed, by a button of its own', async () => {
  const { page } = await answered({ say: 'ok' });
  assert.match(page(), /rickshut/);
  assert.match((await answered({ fail: 'offline' })).page(), /rickshut/);
});

test('after some seconds he says that he is still thinking, but not when the user took the time', async () => {
  const { askRick, hear, V, A, clock } = load({ exp: 'rick' });
  askRick('x'); await tick(); hear({ kind: 'thinking', details: 'claude' }); await tick();
  assert.match(V['x-rick'](), /rickstop[^]*rick\.thinking/);
  clock.now += 8000;
  assert.match(V['x-rick'](), /rick\.still_thinking Claude/);
  await hear(question); A.rickanswer('5,allow');
  assert.doesNotMatch(V['x-rick'](), /still_thinking/);
});

test('a typed answer leaves the field ready, and never takes the keyboard from another window', async () => {
  const { page, focused } = await answered({ say: 'ok' });
  assert.match(page(), /\[ask]/);
  assert.deepEqual(focused, ['question']);
  const away = load({ exp: 'rick' });
  away.known.isAtWindow = false;
  away.askRick('x'); await tick(); away.finish({ say: 'ok' }); await tick();
  assert.deepEqual(away.focused, []);
  assert.deepEqual((await answered({ say: 'ok' }, {}, true)).focused, [], 'he was spoken to');
  assert.deepEqual((await answered({ fail: 'offline' })).focused, []);
});

test('a field left with the keyboard in another window does not hold the island open', async () => {
  const { known, S, fold } = await answered({ say: 'ok' });
  known.isTyping = true; fold();
  assert.equal(S.exp, 'rick');
  known.isAtWindow = false; fold();
  assert.equal(S.exp, null);
});

test('the button of a permission says what it does, and is red for what cannot go back', async () => {
  const asks = async (items, more = {}) => {
    const { askRick, hear, V } = load({ exp: 'rick' });
    askRick('x'); await tick();
    await hear({ kind: 'ask', ticket: 5, details: { items: items.map(([name, count]) => ({ name, input: { text: '' }, facts: { items: Array(count).fill({}) } })), is_deleting: false, ...more } });
    return V['x-rick']().match(/<button class="([^"]*)" data-do="rickanswer:5,allow" disabled>([^<]*)/).slice(1);
  };
  assert.deepEqual(await asks([['file.move', 3]]), ['p a', 'rick.yes_move 3']);
  assert.deepEqual(await asks([['file.move', 1], ['folder.create', 1]]), ['p a', 'rick.yes_all 2']);
  assert.deepEqual(await asks([['note.create', 0]]), ['p a', 'rick.do']);
  assert.deepEqual(await asks([['computer.restart', 0]]), ['p a danger', 'rick.yes_restart 0']);
  assert.deepEqual(await asks([['file.delete', 2]], { is_deleting: true }), ['p a danger', 'rick.delete_items 2']);
});

test('the notice of an answer has room for two lines', async () => {
  const { askRick, S, finish, N } = load({ exp: 'rick' });
  askRick('x'); await tick(); S.exp = null; finish({ say: 'ok' }); await tick();
  assert.match(N.rickdone().join(), /class="two-lines">ok</);
});

test('a small mark tells whether it was answered here or on the internet, and what the island read is not told as sent', async () => {
  const markOf = html => html.match(/answered-where" role="img" aria-label="([^"]*)"/)?.[1];
  for (const [by, words, mark] of [['claude', '', 'rick.cloud_by Claude'], ['ollama', '', 'rick.here_by Ollama'], ['claude', 'Ana: hi', 'rick.cloud_but_read_here Claude']]) {
    const rick = load({ exp: 'rick' });
    rick.askRick('x'); await tick(); if (words) rick.setOwnWords(words); rick.finish({ say: 'ok', by }); await tick();
    assert.equal(markOf(rick.V['x-rick']()), mark);
    if (words) assert.match(rick.V['x-rick'](), /ok Ana: hi/);
  }
  const failed = load({ exp: 'rick' });
  failed.askRick('x'); await tick(); failed.finish({ fail: 'offline' }); await tick();
  assert.equal(markOf(failed.V['x-rick']()), undefined);
});

test('where an answer came from is a single line', async () => {
  const { askRick, hear, finish, V } = load({ exp: 'rick' });
  askRick('x'); await tick(); await hear({ kind: 'looked', details: { connection: 'Bank' } });
  finish({ say: 'ok', by: 'codex' }); await tick();
  assert.match(V['x-rick'](), /<small class="by">rick\.by codex · connect\.looked_at Bank<\/small>/);
});

test('always is offered only when Rust says for what, and is told back to it', async () => {
  const { askRick, hear, V, A, replies } = load(), offered = { ...question, details: { ...question.details, always: [{ action: 'file.create', place: '<Desktop>' }] } };
  askRick('x'); await tick(); await hear(question);
  assert.doesNotMatch(V['x-rick'](), /rickanswer:5,always/);
  await hear(offered);
  assert.match(V['x-rick'](), /always\.offers &lt;Desktop>.*rickanswer:5,always" disabled/s);
  A.rickanswer('5,always');
  assert.deepEqual(replies(), [{ ticket: 5, value: 'always' }]);
});

test('what opened in place of a missing program is not learned as its name', async () => {
  for (const [is_another_way, wasLearned] of [[true, false], [false, true]]) {
    const { askRick, hear, finish, V, known } = load({ exp: 'rick' });
    known.cfg.rick.learns = true;
    askRick('abre o fortnite'); await tick();
    await hear({ kind: 'did', details: { name: 'program.open', input: {}, facts: { name: 'Epic Games Launcher' }, undo: null, is_another_way } });
    finish({ say: 'Pronto' }); await tick();
    assert.equal(/opens\.learned/.test(V['x-rick']()), wasLearned);
  }
});

const moving = { kind: 'ask', ticket: 9, details: { items: [{ name: 'file.move', input: {}, facts: { items: [{}] } }], is_deleting: false, has_read_outside: true, starts_in: 10 } };
test('what he is about to do counts only after it was told, and can be done at once', async () => {
  const { askRick, hear, V, known, later, clock, replies, setEars } = load(); let told;
  known.knows = new Promise(done => { told = done });
  askRick('x'); await tick(); await hear(moving); later.length = 0;
  clock.now += 60000;
  assert.match(V['x-rick'](), /rick\.about_to.*rick\.do_now/s);
  assert.deepEqual([later.length, replies().length], [0, 0], 'he is still speaking');
  told(true); await tick();
  assert.match(V['x-rick'](), /rick\.starts_in 10/);
  clock.now += 10000; setEars({ stage: 'writing' });
  later.pop()();
  assert.deepEqual(replies(), [], 'the user may be saying cancel');
  setEars(null); later.pop()();
  assert.deepEqual(replies(), [{ ticket: 9, value: true }]);
});

test('what could be neither heard nor seen waits for an answer', async () => {
  const { askRick, hear, V, known, later, clock, replies } = load();
  known.knows = false;
  askRick('x'); await tick(); await hear(moving); later.length = 0; await tick();
  clock.now += 60000;
  assert.match(V['x-rick'](), /rick\.may_do/);
  assert.deepEqual([later.length, replies().length], [0, 0]);
});
