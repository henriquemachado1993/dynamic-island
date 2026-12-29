const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const NOON = +new Date(2026, 11, 29, 12), MINUTE = 60000, HOUR = 60 * MINUTE;
const tick = () => new Promise(setImmediate);
function load({ file = [], keepsPast = true, isTyping = false } = {}) {
  const clock = { now: NOON }, sent = [], seen = { typed: [], draws: 0, volume: 0 };
  const thread = { scrollHeight: 900, scrollTop: 100 };
  const known = {
    Date: class extends Date { constructor(...given) { super(...(given.length ? given : [clock.now])) } static now() { return clock.now } },
    A: {}, P: {}, N: {}, V: {}, S: { exp: 'rick' }, COMPUTER_ACTIONS: {}, WHEN_CLOSED: [], SCROLLING: '.pane', LOADED: {}, cfg: { rick: { keepsPast, pastDays: 30 } }, rickTalk: null, rickEars: null, isRickTyped: false, forgettingTalk: null, wokenAt: 0,
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: act => `[${act}]`, locale: () => 'pt-BR', p2: n => String(n).padStart(2, '0'), addDays: (time, days) => +time + days * 24 * HOUR, flash() {}, next() {}, toldRows: rows => `[${rows.length} rows]`, hasMore: told => !!told?.more, moreOf: () => '',
    lookOf: ({ name }) => ({ what: name, detail: '' }), isFree: () => false, mindName: String, mindsInUse: () => [], mainMindName: () => '', ballPlace: () => '', earsLine: () => '', earsText: () => '', askLine: () => '[ask]', question: '', typing: () => known.isTyping, isTyping, typeIn: async name => { seen.typed.push(name); return { setSelectionRange: (...caret) => { seen.caret = caret } } }, draw() { seen.draws++ }, sayAtOnce() {}, plainWord: String, openRickPart() {}, foldLater() {}, hasFocus: () => true,
    document: { activeElement: { selectionStart: 4, blur() { seen.left = true } } }, view: { querySelector: () => thread }, isl: { addEventListener: (event, act, how) => { seen.roll = act; seen.how = how } },
    invoke: async (command, given) => { sent.push([command, given]); return command === 'rick_past' ? file : true }
  };
  const page = loadScripts(['rick-looks.js', 'rick-past.js', 'rick-view.js', 'send-button.js', 'earlier-talks.js', 'answered-where.js', 'forget-talk.js', 'rick-thread.js'], { ...known, ISLAND_ACTIONS: {} }, ['beginTalk', 'keepTalk', 'earlierTalks', 'forgetPast', 'forgetTalk', 'openThread', 'threadToEnd', 'isOpen: () => isThreadOpen', 'talk: () => rickTalk', 'read: talks => { pastTalks = talks }']);
  const say = (text, more = {}) => { clock.now += MINUTE; return page.beginTalk({ text, stage: 'done', by: '', acts: [], ask: null, askedAt: clock.now - 1000, doneAt: clock.now, told: { say: 'a ' + text, by: '', refused: false, fail: null }, ...more }) };
  const roll = (deltaY, isOver = false) => { let isStopped = false; seen.roll({ deltaX: 0, deltaY, target: { closest: () => isOver }, stopPropagation() { isStopped = true } }); return isStopped };
  return { ...known, ...page, clock, sent, seen, thread, say, roll, show: () => known.V['x-rick'](), users: () => [...page.earlierTalks()].map(({ user }) => user) };
}
const kept = (id, user, more = {}) => ({ id, at: '2026-12-28T21:14', user, done: [], you: 'ok', ...more });

test('what was said before comes above, the oldest first, and the file only tells what is older', async () => {
  const { say, openThread, show, users } = load({ file: [kept(NOON + MINUTE, 'one'), kept(NOON - 2 * HOUR, 'later'), kept(NOON - 24 * HOUR, 'first')] });
  say('one'); say('two');
  await openThread();
  assert.deepEqual(users(), ['first', 'later', 'one']);
  const page = show(), at = text => page.indexOf(text);
  assert.ok(at('>first<') < at('>one<') && at('a one') < at('>two<') && at('>two<') < at('a two'));
  assert.equal(page.match(/>two</g).length, 1);
});

test('what was said is escaped, and an answer that was left out says why', async () => {
  const { say, openThread, show } = load({ file: [kept(1, '<b>read it', { you: '' }), kept(2, 'x', { you: '<i>y' })] });
  say('<u>now'); await openThread();
  assert.doesNotMatch(show(), /<b>read|<i>y|<u>now/);
  assert.match(show(), /rick\.answer_left_out/);
});

test('with the past turned off only the talks of now are there, and the file is not read', async () => {
  const { say, openThread, users, sent } = load({ keepsPast: false, file: [kept(1, 'old')] });
  say('one'); say('two'); await openThread();
  assert.deepEqual(users(), ['one']);
  assert.deepEqual(sent, []);
});

test('rolling up opens it and leaves the volume alone, and what was being typed goes on', async () => {
  const page = load({ keepsPast: false, isTyping: true }), { say, roll, isOpen, seen } = page;
  say('one'); assert.equal(roll(-1), false);
  say('two');
  assert.equal(roll(1), true); assert.equal(isOpen(), false);
  assert.equal(roll(-1, true), false);
  assert.equal(roll(-1), true); await tick();
  assert.equal(isOpen(), true); assert.equal(seen.how.capture, true);
  assert.deepEqual([seen.left, seen.typed, seen.caret], [true, ['question'], [4, 4]]);
  assert.equal(roll(-1), false);
});

test('a question of his is never covered by the conversation', async () => {
  const { say, openThread, isOpen, talk } = load();
  say('one'); say('two'); talk().ask = { ticket: 1 };
  await openThread();
  assert.equal(isOpen(), false);
});

test('closing the island folds it, and so does the button', async () => {
  const { say, openThread, isOpen, WHEN_CLOSED, A, show } = load();
  say('one'); await openThread(); assert.match(show(), /foldthread/);
  A.foldthread(); assert.equal(isOpen(), false);
  await openThread(); WHEN_CLOSED.forEach(tell => tell()); assert.equal(isOpen(), false);
});

test('what is deleted in the settings, or forgotten, is not shown any more', async () => {
  const { say, forgetPast, forgetTalk, users, talk, read, keepTalk } = load({ keepsPast: false });
  say('one'); const two = say('two'); say('three');
  await forgetPast([two.doneAt + 5]);
  assert.deepEqual(users(), ['one']);
  assert.equal(talk().text, 'three');
  forgetTalk('forget this conversation');
  assert.deepEqual(users(), []);
  assert.equal(talk(), null);
});

test('one that was asked again with more words is told once, and after a day it comes from the file', () => {
  const { say, users, clock, keepTalk } = load({ keepsPast: false });
  say('turn on', { unheard: 'turn on the light' }); say('turn on the light'); say('next');
  assert.deepEqual(users(), ['turn on the light']);
  clock.now += 25 * HOUR; say('today'); say('now');
  assert.deepEqual(users(), ['today']);
});

test('only the last ones are drawn, and the older come without moving what is read', async () => {
  const { say, openThread, show, A, thread } = load({ file: Array.from({ length: 70 }, (_, at) => kept(1000 - at, 'f' + at)) });
  say('one'); await openThread();
  assert.equal(show().match(/by-user/g).length, 31);
  A.oldertalks();
  assert.equal(show().match(/by-user/g).length, 61);
  assert.equal(thread.scrollTop, 100);
  assert.match(show(), /oldertalks/); A.oldertalks(); assert.doesNotMatch(show(), /oldertalks/);
});
