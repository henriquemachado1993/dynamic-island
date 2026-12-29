const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeCollection, loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load({ ready = true, isHere = true, mic = null, orders = {} } = {}) {
  const woken = [], sent = [], asked = [], answers = [], heard = {};
  const known = {
    collection: fakeCollection, COMPUTER_ACTIONS: { 'file.move': {} },
    told: [], tellOrder: (text, { name }) => known.told.push([text, name]),
    speaks: ['pt-BR', 'en-US'], LANGUAGES: { pt: {}, en: {} }, localeOf: code => ({ pt: 'pt-BR', en: 'en-US' })[code] ?? code,
    WHEN_CLOSED: [], isl: { matches: () => false }, typing: () => false, typeIn() {}, close() { known.S.exp = null }, clearTimeout() {}, playCue: what => known.invoke('rick_cue', { what }), question: '', hearLoudness() {}, speechChosen: () => ({ maker: 'pocket', voice: 'alba' }), speechSpeed: () => 1, namesToSay: language => ['names in ' + language], woken, wakeRick: () => woken.push(1), rickWords: ({ say }) => say,
    threadToEnd() {}, isThreadOpen: false, A: { rickanswer: choice => answers.push(choice), rickstop: () => answers.push('stop'), tab() {} }, V: {}, SUB: {}, HEARD: {}, summary: {}, TAB_SHOWN: {}, opened: [], openRickPart: page => known.opened.push(page), S: { exp: null, covered: false }, sys: { mic_app: mic }, cfg: { rick: { on: true } }, rickTalk: null, RICK_LOOKS: {},
    ISLAND_ACTIONS: { 'volume.set': { icon: 'vol', says: ({ percent }) => ['Volume', percent + '%'], run: () => () => {} }, 'radio.switch': {}, 'reminder.create': { icon: 'bell', says: () => ['Reminder', ''], run: () => () => {} } }, saveRick: change => Object.assign(known.cfg.rick, change), load: (name, usual) => usual, store() {}, draw() {}, C: String, I: String, bt: String, esc: String, locale: () => 'pt-BR', console: { error() {} }, later: [], setTimeout: act => known.later.push(act),
    plainWord: word => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), lookOf: ({ name, whole = [] }) => ({ what: name, detail: '', whole, rows: [['a.pdf']] }), listen: (event, act) => { heard[event] = act }, readCommand: text => orders[text] ?? null, whyNot: () => '', rickReady: () => ready, askRick: (text, isSpoken) => asked.push([text, isSpoken]),
    answerRick: isYes => answers.push(`7,${isYes ? 'allow' : 'deny'} at once`), rickBusy: () => !!known.busy, invoke: async (command, given) => { sent.push([command, given]); if (command === 'rick_say' && known.saying) await known.saying; if (command === 'rick_deaf') await known.closing; return command === 'rick_voice' ? { is_here: isHere, speaks: known.speaks, megabytes: 425 } : command === 'rick_listen' ? true : command === 'rick_say' ? 200 : command === 'rick_join' ? !known.isLate : undefined }
  };
  // What is shared changes while the test runs, as it does in the page.
  const loaded = loadScripts(['hunch-reader.js', 'hunch.js', 'earlier-talks.js', 'opening-words.js', 'search-words.js', 'opening-names.js', 'screen-words.js', 'spoken-words.js', 'long-answer.js', 'rick-shown.js', 'rick-ears.js', 'turn-taking.js', 'interrupting.js'], known, ['breakSilence', 'tellAloud', 'times: () => voiceTimes', 'sayAloud', 'needsClick', 'askAloud', 'tellWhatComes', 'talkByKeys', 'earsText', 'getEars: () => rickEars', 'talk: value => value === undefined ? rickTalk : (rickTalk = value)', 'busy: is => { rickBusy = () => is }']);
  const hear = async (kind, more) => { await heard['rick-voice']({ kind, ...more }); await tick() };
  return { ...known, ...loaded, known, sent, asked, answers, hear, names: () => sent.map(([name]) => name), async open() { await known.A.rickears(); await tick(); await hear('ready', { took: 130 }) }, say: text => hear('said', { text }) };
}
const asking = more => ({ ask: { ticket: 7, items: [{ name: 'radio.switch' }], isDeleting: false, hasReadOutside: false, startsAt: 0, ...more } });

test('without the voice on this computer the microphone does not open', async () => {
  const { A, opened, names, getEars } = load({ isHere: false });
  await A.rickears();
  assert.deepEqual([names().includes('rick_listen'), getEars(), ...opened], [false, null, 'rickhear']);
});

test('what was said is asked as if it had been typed', async () => {
  const ears = load(); await ears.open(); await ears.say('E aí, Rick, abre o Spotify.');
  assert.deepEqual(ears.asked, [['Abre o Spotify', true]]);
});

test('an order that needs no AI is done at once and can be undone', async () => {
  const ears = load({ ready: false, orders: { 'Volume 30': { name: 'volume.set', input: { percent: 30 } } } });
  await ears.open(); await ears.say('Volume 30.');
  assert.equal(ears.talk().acts[0].detail, '30%');
  assert.deepEqual(ears.told, [['Volume 30', 'volume.set']], 'Rick knows of it');
  assert.equal(typeof ears.talk().acts[0].undo, 'function');
  await ears.say('Conte uma história');
  assert.match(ears.earsText(), /voice_no_ai Conte uma história/);
  assert.deepEqual(ears.asked, []);
});

test('a yes by voice is enough for what is sensitive, and never for deleting or turning off', async () => {
  const ears = load(); await ears.open();
  for (const more of [{ isDeleting: true }, { isRunning: true }, { startsAt: 5 }, { isDeleting: true, hasReadOutside: true }, { items: [{ name: 'radio.switch' }, { name: 'computer.shutdown' }] }]) {
    ears.talk(asking(more)); await ears.say('Sim'); await ears.say('Rick, permitir.');
    assert.deepEqual(ears.answers, [], JSON.stringify(more));
    assert.match(ears.earsText(), /voice_click/);
  }
  ears.talk(asking()); await ears.say('Pode fazer.');
  ears.talk(asking({ isDeleting: true })); await ears.say('Não');
  assert.deepEqual(ears.answers, ['7,allow', '7,deny at once']);
});

test('after a text was read, leave is given to him by name', async () => {
  const ears = load(); await ears.open(); ears.talk(asking({ hasReadOutside: true }));
  for (const text of ['Sim', 'Permitir', 'Rick, sim', 'Rick, permitir tudo que ele pedir', 'Abre o Spotify']) {
    await ears.say(text);
    assert.deepEqual(ears.answers, [], text);
    assert.match(ears.earsText(), /voice_permit/);
  }
  await ears.say('Rick, permitir.');
  ears.talk(asking({ hasReadOutside: true })); await ears.say('Não');
  assert.deepEqual(ears.answers, ['7,allow', '7,deny at once']);
});

test('a yes to a question that was put away brings it back to be seen', async () => {
  const ears = load(); await ears.open(); ears.talk(asking()); ears.busy(true);
  ears.S.exp = null; await ears.say('Permitir');
  assert.deepEqual([[...ears.answers], ears.S.exp], [[], 'rick']);
  await ears.say('Permitir');
  assert.deepEqual(ears.answers, ['7,allow']);
});

test('a no counts even with the question put away', async () => {
  const ears = load(); await ears.open(); ears.talk(asking()); ears.busy(true);
  ears.S.exp = null; await ears.say('Não');
  assert.deepEqual(ears.answers, ['7,deny at once']);
});

test('while a question waits, other words do not start another request', async () => {
  const ears = load(); await ears.open(); ears.talk(asking());
  await ears.say('Abre o Spotify');
  assert.deepEqual([ears.asked, ears.answers], [[], []]);
});

test('giving up stops him, and with nothing going on closes the microphone', async () => {
  const ears = load(); await ears.open();
  ears.busy(true); await ears.say('Cancela'); assert.deepEqual(ears.answers, ['stop']);
  ears.busy(false); await ears.say('Não, deixa pra lá.');
  assert.equal(ears.getEars(), null);
  assert.ok(ears.names().includes('rick_deaf'));
});

test('he stays quiet in a meeting, in full screen and with the microphone closed', async () => {
  const closed = load(); await closed.sayAloud('oi'); assert.ok(!closed.names().includes('rick_say'));
  const meeting = load({ mic: { name: 'Teams' } }); await meeting.open(); await meeting.sayAloud('oi'); assert.ok(!meeting.names().includes('rick_say'));
  const alone = load(); await alone.open(); await alone.sayAloud('oi'); assert.ok(alone.names().includes('rick_say'));
  alone.S.covered = true; await alone.sayAloud('de novo'); assert.equal(alone.names().filter(name => name === 'rick_say').length, 1);
});

const cues = ears => ears.sent.filter(([name]) => name === 'rick_cue').map(([, { what }]) => what);
test('the shortcut opens and closes it, with sounds in place of the screen', async () => {
  const ears = load();
  await ears.talkByKeys(); await tick(); await ears.hear('ready', { took: 100 });
  assert.equal(ears.getEars().byKeys, true);
  await ears.talkByKeys(); await tick();
  assert.deepEqual([cues(ears), ears.getEars()], [['on', 'off'], null]);
  const clicked = load(); await clicked.open(); await clicked.A.rickears();
  assert.deepEqual(cues(clicked), []);
});

test('with a game over the island, a sound tells that an order was done', async () => {
  for (const isCovered of [true, false]) {
    const ears = load({ orders: { 'Volume 30': { name: 'volume.set', input: { percent: 30 } } } });
    await ears.talkByKeys(); await tick(); await ears.hear('ready', { took: 100 });
    ears.S.covered = isCovered; await ears.say('Volume 30');
    assert.equal(cues(ears).includes('done'), isCovered);
  }
});

test('under a full screen a yes counts only after the question was heard', async () => {
  const ears = load({ mic: { name: 'Discord' } });
  await ears.talkByKeys(); await tick(); await ears.hear('ready', { took: 100 });
  ears.S.covered = true; ears.talk(asking());
  await ears.askAloud(ears.talk().ask); await ears.say('Sim');
  assert.deepEqual([ears.answers, cues(ears).includes('ask')], [[], true]);
  await ears.say('Não');
  assert.deepEqual(ears.answers, ['7,deny at once']);
  const heard = load();
  await heard.talkByKeys(); await tick(); await heard.hear('ready', { took: 100 });
  heard.S.covered = true; heard.talk(asking());
  await heard.askAloud(heard.talk().ask); await heard.say('Sim');
  assert.match(heard.sent.find(([name]) => name === 'rick_say')[1].text, /radio\.switch, a\.pdf/);
  assert.deepEqual(heard.answers, ['7,allow']);
});

test('words that are not for him do not open the closed island, and a request does', async () => {
  const ears = load(); await ears.open(); ears.S.exp = null;
  await ears.say('…'); assert.equal(ears.S.exp, null);
  await ears.say('Rick?'); assert.equal(ears.S.exp, 'rick');
});

test('closing the microphone with nothing to show closes the island too', async () => {
  const ears = load(); await ears.open();
  assert.equal(ears.S.exp, 'rick');
  await ears.A.rickball();
  assert.deepEqual([ears.getEars(), ears.S.exp], [null, null]);
});

test('two requests in one sentence go to the AI, and do not become the name of a reminder', async () => {
  const two = 'Me lembra da luz amanhã e abaixa o som', one = 'Me lembra da luz amanhã', reminder = { name: 'reminder.create', input: {} };
  const ears = load({ orders: { [two]: reminder, [one]: reminder } }); await ears.open();
  await ears.say(one); assert.deepEqual(ears.asked, []);
  await ears.say(two); assert.deepEqual(ears.asked, [[two, true]]);
  const alone = load({ ready: false, orders: { [two]: reminder } }); await alone.open(); await alone.say(two);
  assert.equal(alone.talk().acts.length, 1);
});

test('the AI in use opens with the microphone, and again when the user speaks', async () => {
  const ears = load(); await ears.open();
  assert.equal(ears.woken.length, 1);
  await ears.hear('speaking');
  assert.equal(ears.woken.length, 2);
});

test('the times of an answer are kept, but not when a question waited for the user', async () => {
  const ears = load(); await ears.open();
  await ears.hear('said', { text: 'Abre o Spotify', waited: 1000 });
  await ears.tellAloud({ told: { say: 'ok' }, aiTook: 1300, wasAsked: true });
  assert.equal(ears.times(), null);
  await ears.tellAloud({ told: { say: 'ok' }, aiTook: 1300 });
  assert.deepEqual({ ...ears.times() }, { heard: 1000, ai: 1300, voice: 200 });
});

const thinking = more => ({ stage: 'thinking', isSpoken: true, text: 'Abaixa o volume', acts: [], ask: null, askedAt: Date.now(), ...more });
const joined = ears => ears.sent.filter(([name]) => name === 'rick_goes_on' || name === 'rick_join').map(([name, given]) => given?.words ?? name);
async function goOn(ears, talk, words = 'só para vinte') {
  ears.talk(talk); ears.busy(true);
  await ears.hear('speaking'); await ears.say(words);
}

test('who goes on right after a pause completes the request already being thought about', async () => {
  const ears = load(); await ears.open();
  await goOn(ears, thinking());
  assert.deepEqual(joined(ears), ['rick_goes_on', 'Só para vinte']);
  assert.equal(ears.talk().text, 'Abaixa o volume Só para vinte');
  assert.equal(ears.asked.length, 0);
});

test('a noise, a no and what comes late add nothing, and he does not go on waiting', async () => {
  const noise = load(); await noise.open(); noise.talk(thinking()); noise.busy(true);
  await noise.hear('speaking'); await noise.hear('noise');
  assert.deepEqual(joined(noise), ['rick_goes_on', '']);
  const no = load(); await no.open(); await goOn(no, thinking(), 'cancela');
  assert.deepEqual([joined(no), no.answers], [['rick_goes_on', ''], ['stop']]);
  for (const talk of [thinking({ askedAt: Date.now() - 5000 }), thinking({ acts: [{}] }), thinking({ isSpoken: false })]) {
    const late = load(); await late.open(); await goOn(late, talk);
    assert.deepEqual(joined(late), []);
  }
});

test('what comes when the request has just ended is asked next', async () => {
  const ears = load(); await ears.open(); ears.known.isLate = true;
  await goOn(ears, thinking());
  assert.equal(ears.talk().unheard, 'Só para vinte');
});

test('when he takes long he says so once, and never over the user or after the answer', async () => {
  const said = ears => ears.names().filter(name => name === 'rick_say').length;
  const ears = load(); await ears.open();
  const talk = ears.talk(thinking()); ears.breakSilence(talk);
  ears.known.later.pop()(); await tick();
  assert.equal(said(ears), 1);
  await ears.hear('speaking'); ears.breakSilence(talk); ears.known.later.pop()(); await tick();
  assert.equal(said(ears), 1);
  await ears.hear('noise'); talk.stage = 'done'; ears.breakSilence(talk); ears.known.later.pop()(); await tick();
  assert.equal(said(ears), 1);
});

/* Rick in the middle of an answer, until the test ends it */
async function whileSpeaking(answer = 'O lembrete ficou para amanhã às nove', given) {
  const ears = load(given); await ears.open();
  let end;
  ears.known.saying = new Promise(done => { end = done });
  const spoken = ears.sayAloud(answer); await tick();
  return { ears, spoken, end };
}
const orders = ears => ears.sent.filter(([name]) => name === 'rick_pause' || name === 'rick_quiet').map(([name, given]) => given ? given.paused : name);

test('a noise or an aham lets him go on, and a request over him is taken', async () => {
  for (const [heard, expected] of [[null, [true, false]], ['Aham.', [true, false]], ['Sim', [true, false]], ['', [true, false]], ['Abaixa o volume', [true, 'rick_quiet']]]) {
    const { ears } = await whileSpeaking();
    await ears.hear('speaking');
    await (heard == null ? ears.hear('noise') : ears.say(heard));
    assert.deepEqual(orders(ears), expected, String(heard));
    assert.equal(ears.asked.length, heard === 'Abaixa o volume' ? 1 : 0);
  }
});

test('asked to be quiet he only stops, and the microphone stays open', async () => {
  for (const heard of ['Para', 'Chega!', 'Cancela']) {
    const { ears } = await whileSpeaking();
    await ears.hear('speaking'); await ears.say(heard);
    assert.deepEqual(orders(ears), [true, 'rick_quiet'], heard);
    assert.ok(ears.getEars());
    assert.equal(ears.asked.length, 0);
  }
});

test('his own words from the speakers are not a request, and he stops listening over himself', async () => {
  const { ears, end, spoken } = await whileSpeaking();
  await ears.hear('speaking'); await ears.say('ficou para amanhã às nove');
  assert.deepEqual(orders(ears), [true, false]);
  assert.equal(ears.asked.length, 0);
  end(); await spoken;
  ears.known.saying = null;
  await ears.sayAloud('Outra resposta');
  assert.equal(ears.sent.filter(([name]) => name === 'rick_say').at(-1)[1].interrupts, 'never');
  assert.equal(ears.sent.filter(([name]) => name === 'rick_say').at(-1)[1].names[0], 'names in pt-BR');
});

test('a question is heard to the end, because a yes answers all of it', async () => {
  const ears = load(); await ears.open();
  await ears.sayAloud('Apago o arquivo?', false);
  assert.equal(ears.sent.at(-1)[1].interrupts, 'never');
  await ears.sayAloud('Pronto');
  assert.equal(ears.sent.at(-1)[1].interrupts, 'headphones');
});

test('who completes the request starts the wait over', async () => {
  const ears = load(); await ears.open();
  const talk = ears.talk(thinking()); ears.busy(true); ears.breakSilence(talk);
  const [first] = ears.known.later.splice(0);
  await ears.hear('speaking'); await ears.say('só para vinte');
  first(); await tick();
  assert.ok(!ears.names().includes('rick_say'));
  ears.known.later.pop()(); await tick();
  assert.ok(ears.names().includes('rick_say'));
});

test('an answer is said in the language it was written in, and what the island says in its own', async () => {
  const ears = load(); await ears.open();
  const said = async told => { await ears.tellAloud({ told }); return ears.sent.filter(([name]) => name === 'rick_say').at(-1)[1].language };
  assert.equal(await said({ say: 'It is three.', language: 'en' }), 'en-US');
  assert.equal(await said({ say: 'São três.', language: 'pt' }), 'pt-BR');
  assert.equal(await said({ say: 'Son las tres.', language: 'es' }), 'es');
  assert.equal(await said({ say: 'Feito.', language: '' }), 'pt-BR');
});

test('without a voice of that language the answer is only written', async () => {
  const ears = load(); ears.known.speaks = ['pt-BR']; await ears.open();
  await ears.tellAloud({ told: { say: 'It is three.', language: 'en' } });
  assert.ok(!ears.names().includes('rick_say'));
});

test('a quick close and open reach the microphone in that order', async () => {
  const ears = load(); await ears.open();
  let closed; ears.known.closing = new Promise(done => { closed = done });
  await ears.A.rickears(); await ears.A.rickears(); await tick();
  assert.equal(ears.names().filter(name => name === 'rick_listen').length, 1, 'it waits for the first one to close');
  closed(); await tick();
  assert.deepEqual(ears.names().filter(name => ['rick_listen', 'rick_deaf'].includes(name)), ['rick_listen', 'rick_deaf', 'rick_listen']);
  assert.equal(ears.getEars().stage, 'opening');
});

test('closed before its turn came, the microphone does not open', async () => {
  const ears = load(); await ears.open();
  let closed; ears.known.closing = new Promise(done => { closed = done });
  for (let click = 0; click < 3; click++) await ears.A.rickears();
  closed(); await tick();
  assert.deepEqual([ears.names().filter(name => name === 'rick_listen').length, ears.getEars()], [1, null]);
});

test('under a full screen the text of a file is not said, so a yes to it waits for the eyes', async () => {
  const ears = load();
  await ears.talkByKeys(); await tick(); await ears.hear('ready', { took: 100 });
  ears.S.covered = true; ears.talk({ ...asking(), ask: { ...asking().ask, items: [{ name: 'file.create', whole: [{ text: '<h1>' }] }] } });
  await ears.askAloud(ears.talk().ask); await ears.say('Sim');
  assert.deepEqual(ears.answers, []);
});

test('what is about to be done is said with how to cancel, over a game too, and cancel stops it', async () => {
  const rick = load(), ask = { ...asking().ask, isComing: true, items: [{ name: 'file.move' }] };
  await rick.open(); rick.getEars().byKeys = true; rick.S.covered = true; rick.talk({ ask });
  assert.equal(await rick.tellWhatComes(ask), true);
  assert.match(rick.sent.find(([command]) => command === 'rick_say')[1].text, /^rick\.will file\.move.*rick\.voice_cancel/);
  await rick.say('cancela');
  assert.deepEqual(rick.answers, ['7,deny at once']);
});

test('without his voice, only what is on the screen counts as told', async () => {
  const rick = load(), { ask } = asking();
  assert.equal(await rick.tellWhatComes(ask), true);
  rick.S.covered = true;
  assert.equal(await rick.tellWhatComes(ask), false);
});
