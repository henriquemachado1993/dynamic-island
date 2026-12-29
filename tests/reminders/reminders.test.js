const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const NAMES = ['readReminder', 'readClock', 'nextTime', 'reminders', 'newReminder', 'lookAtReminders', 'insistentReminders', 'dueReminders', 'LEAVE_PAGE', 'watchRow: row => { view = { querySelector: () => row } }'];
const FILES = ['records.js', 'reminder-words.js', 'reminders.js', 'reminder-notice.js', 'reminder-list.js', 'reminder-form.js', 'event-choices.js', 'event-form.js'];
/* a clock the test moves; the page's own timer is kept in `island.wake` */
function load({ language = 'pt-BR', saved = {}, off = [] } = {}) {
  const clock = { now: new Date(2026, 11, 22, 10, 0).getTime() }, flashed = [], alarms = [], island = { wake: null, pause: 0 };
  class FakeDate extends Date { constructor(...given) { super(...(given.length ? given : [clock.now])) } static now() { return clock.now } }
  const S = { exp: null, note: null }, A = { tab() {} };
  const known = {
    Date: FakeDate, S, A, P: {}, H: {}, V: {}, N: {}, RANK: {}, EACH_COUNTS: new Set(), SENT_AWAY: {}, SWITCHED: {}, TAB_BADGES: {}, TAB_WIDTHS: {}, PAGE_INSIDE: {}, summary: {}, waiting: [], html: '', month: 0, showCal: false, HOLDS_OPEN: [], p2: n => String(n).padStart(2, '0'), lowerFirst: text => text[0].toLowerCase() + text.slice(1),
    cfg: { remindsound: true }, tabOn: () => true, tr: key => key, esc: text => String(text).replace(/</g, '&lt;'), I: name => `[${name}]`, bt: act => `<button data-do="${act}">`, C: String, hub: () => '', note: (...parts) => parts.join(' '), toggle: () => '', monthGrid: () => '',
    locale: () => language, dateText: (date, parts) => date.toLocaleString(language, { hourCycle: 'h23', ...parts }), daysAgo: time => Math.round((new Date(clock.now).setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86400000),
    crypto: globalThis.crypto, load: (name, usual) => saved[name] ? JSON.parse(saved[name]) : usual, store: (name, value) => { saved[name] = JSON.stringify(value) },
    document: { addEventListener() {} }, draw() {}, allowed: kind => !off.includes(kind), parseTimer: () => null, view: null,
    setTimeout: (run, pause) => { island.wake = run; island.pause = pause; return 1 }, clearTimeout() { island.wake = null },
    invoke: async (command, { on } = {}) => { if (command === 'alarm') alarms.push(on) },
    flash(k, ms, data) { if (off.includes(k)) return; flashed.push([k, ms, data.ids.length]); S.note = { k, ms, data } }, next() { S.note = null },
    dismiss() { known.SENT_AWAY[S.note.k]?.(S.note); S.note = null }
  };
  const page = loadScripts(FILES, known, NAMES);
  const pass = ms => { clock.now += ms; page.lookAtReminders() };
  return { ...page, known, S, A, H: known.H, V: known.V, clock, flashed, alarms, island, saved, pass, sendAway() { known.SENT_AWAY[S.note.k](S.note); S.note = null } };
}
const MINUTE = 60000, HOUR = 60 * MINUTE;
const local = (...parts) => new Date(...parts).getTime();
/* Tuesday, December 22 2026, 10:00 */
const read = (text, language) => { const { title, level, repeat, at } = load({ language }).readReminder(text, new Date(2026, 11, 22, 10, 0)), when = at && new Date(at); return [title, when && `${when.getDate()}/${when.getMonth() + 1} ${when.getHours()}:${String(when.getMinutes()).padStart(2, '0')}`, level, repeat] };

test('a reminder is read as it is written', () => {
  const cases = {
    'pagar academia amanhã 10h !!': ['pagar academia', '23/12 10:00', 'urgent', ''],
    'Ligar para Ana às 14h30': ['Ligar para Ana', '22/12 14:30', 'normal', ''],
    'tomar remédio todo dia às 9h': ['tomar remédio', '23/12 9:00', 'normal', 'daily'],
    'tirar o bolo em 20 min !': ['tirar o bolo', '22/12 10:20', 'attention', ''],
    'reunião na sexta às 15h': ['reunião', '25/12 15:00', 'normal', ''],
    'lixo toda segunda 20h': ['lixo', '28/12 20:00', 'normal', 'weekly'],
    'boleto dia 5 importante': ['boleto', '5/1 9:00', 'attention', ''],
    'dentista 15/01 8:15': ['dentista', '15/1 8:15', 'normal', ''],
    'jantar hoje 8h da noite': ['jantar', '22/12 20:00', 'normal', ''],
    'aula depois de amanhã à tarde': ['aula', '24/12 14:00', 'normal', ''],
    'call Ana tomorrow at 9am': ['call Ana', '23/12 9:00', 'normal', ''],
    'stand-up every weekday at 9:30': ['stand-up', '23/12 9:30', 'normal', 'workdays'],
    'water the plants in 2 hours urgent': ['water the plants', '22/12 12:00', 'urgent', '']
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(read(text), expected, text);
  assert.equal(read('dentist 01/15 9am', 'en-US')[1], '15/1 9:00');
});

test('what only looks like a time stays in the text', () => {
  for (const text of ['comprar 2 pães', 'pagar segunda via do boleto', 'ler 1/2 do livro', 'as 3 contas', 'estudar 2 horas', 'amanhecer', 'Parabéns!']) assert.deepEqual(read(text).slice(0, 2), [text, null], text);
  assert.equal(read('amanhã')[0], 'amanhã');
});

test('a time typed alone', () => {
  const { readClock } = load(), clock = text => { const found = readClock(text); return found && [...found] };
  for (const [text, expected] of [['9', [9, 0]], ['930', [9, 30]], ['21:40', [21, 40]], ['9h30', [9, 30]], ['9pm', [21, 0]], ['25', null], ['9:75', null], ['x', null]]) assert.deepEqual(clock(text), expected, text);
});

test('repeating keeps the day of the month, skips weekends and what was missed', () => {
  const { nextTime } = load(), next = (at, repeat, now = at, startsAt = at) => nextTime({ at, repeat, startsAt }, now);
  const january = local(2027, 0, 31, 9), february = next(january, 'monthly');
  assert.equal(february, local(2027, 1, 28, 9));
  assert.equal(next(february, 'monthly', february, january), local(2027, 2, 31, 9));
  assert.equal(next(local(2026, 11, 25, 9), 'workdays'), local(2026, 11, 28, 9));
  assert.equal(next(local(2026, 11, 1, 9), 'daily', local(2026, 11, 22, 10)), local(2026, 11, 23, 9));
  assert.equal(next(local(2028, 1, 29, 9), 'yearly'), local(2029, 1, 28, 9));
});

test('with nothing scheduled it does not wake at all', () => {
  const island = load(); island.lookAtReminders();
  assert.equal(island.island.wake, null);
  island.newReminder({ title: 'a' }); island.lookAtReminders();
  assert.equal(island.island.wake, null);
  island.newReminder({ title: 'b', at: island.clock.now + 5000 }); island.lookAtReminders();
  assert.equal(island.island.pause, 5000);
});

test('attention is told once, and stays until answered', () => {
  const { newReminder, pass, flashed, alarms, insistentReminders, A, S, clock } = load();
  const { id } = newReminder({ title: 'a', level: 'attention', at: clock.now + MINUTE });
  pass(0); assert.equal(flashed.length, 0);
  pass(MINUTE); S.note = null; pass(HOUR);
  assert.deepEqual(flashed, [['remind', 20000, 1]]);
  assert.deepEqual(alarms, [true]);
  assert.equal(insistentReminders().length, 1);
  A.putoff(`${id},30`);
  assert.equal(insistentReminders().length, 0);
  pass(30 * MINUTE);
  assert.equal(flashed.length, 2);
  A.finish(id);
  assert.equal(S.note, null);
  assert.equal(insistentReminders().length, 0);
});

test('an urgent one has no time limit, rings each minute for a while, and returns when sent away', () => {
  const island = load(), { newReminder, pass, flashed, alarms, A, S, clock } = island, { id } = newReminder({ title: 'a', level: 'urgent', at: clock.now });
  for (let i = 0; i < 60; i++) pass(30000);
  assert.deepEqual(flashed, [['remindurgent', 0, 1]]);
  assert.equal(alarms.length, 10);
  island.sendAway(); pass(4 * MINUTE);
  assert.equal(flashed.length, 1);
  pass(MINUTE);
  assert.equal(flashed.length, 2);
  A.finish(id); pass(HOUR);
  assert.equal(alarms.at(-1), false);
  assert.equal(S.note, null);
  assert.equal(flashed.length, 2);
});

test('turning the notices off leaves the urgent ones', () => {
  const { newReminder, pass, flashed, alarms, clock } = load({ off: ['remind'] });
  newReminder({ title: 'a', level: 'attention', at: clock.now }); pass(0);
  assert.equal(alarms.length, 0);
  newReminder({ title: 'b', level: 'urgent', at: clock.now }); pass(0);
  assert.deepEqual(flashed, [['remindurgent', 0, 1]]);
});

test('several missed while the computer was off come in one notice, once', () => {
  const saved = {}, before = load({ saved });
  before.newReminder({ title: 'a', at: before.clock.now - HOUR }); before.newReminder({ title: 'b', at: before.clock.now - 2 * HOUR });
  const back = load({ saved }); back.pass(0);
  assert.deepEqual(back.flashed, [['remind', 20000, 2]]);
  const again = load({ saved }); again.pass(0);
  assert.deepEqual(again.flashed, []);
  assert.equal(again.dueReminders().length, 2);
});

test('finishing one that repeats moves it to the next time, and can be taken back', () => {
  const { newReminder, reminders, A, clock } = load(), at = clock.now - HOUR, { id } = newReminder({ title: 'a', at, repeat: 'daily' });
  A.finish(id);
  assert.equal(reminders.find(id).at, at + 24 * HOUR);
  A.undo();
  assert.equal(reminders.find(id).at, at);
});

test('the list and the form escape what was typed, and leave the page with Backspace', () => {
  const { newReminder, A, H, LEAVE_PAGE, clock } = load(), { id } = newReminder({ title: '<b>x', note: '<i>y', at: clock.now + HOUR });
  assert.ok(!/<b>x|<i>y/.test(H.remind()));
  A.openreminder(id);
  assert.match(H.remind(), /remindlevel:urgent/);
  assert.ok(!/<b>x|<i>y/.test(H.remind()));
  assert.ok(LEAVE_PAGE.remind());
  assert.ok(!LEAVE_PAGE.remind());
});

test('ticking a row lets it leave before the list changes, and only once', () => {
  const page = load(), { newReminder, reminders, A, clock } = page, { id } = newReminder({ title: 'a', at: clock.now + HOUR }), looks = new Set();
  page.watchRow({ closest: () => ({ classList: { contains: look => looks.has(look), add: look => looks.add(look) } }) });
  A.tickoff(id);
  const { wake } = page.island;
  page.island.wake = null; A.tickoff(id);
  assert.equal(page.island.wake, null);
  assert.equal(reminders.find(id).doneAt, null);
  assert.ok(looks.has('leaving'));
  wake();
  assert.equal(reminders.find(id).doneAt, clock.now);
});

test('undoing is offered below the list, so no row moves under the pointer', () => {
  const { newReminder, A, H, clock } = load(), first = newReminder({ title: 'a', at: clock.now + HOUR });
  newReminder({ title: 'b', at: clock.now + HOUR });
  A.finish(first.id);
  assert.ok(H.remind().indexOf('data-do="undo"') > H.remind().lastIndexOf('tickoff:'));
});

test('one for workdays never starts on a weekend', () => {
  const first = (text, ...now) => { const at = new Date(load().readReminder(text, new Date(2026, 11, ...now)).at); return [at.getDate(), at.getHours()] };
  assert.deepEqual(first('relatório todo dia útil às 9h', 25, 22), [28, 9]);
  assert.deepEqual(first('relatório todo dia útil às 9h', 26, 8), [28, 9]);
  assert.deepEqual(first('relatório dias úteis', 26, 15), [28, 9]);
  assert.deepEqual(first('relatório dias úteis', 25, 23, 30), [28, 9]);
  assert.deepEqual(first('relatório dias úteis', 22, 15), [22, 16]);
});

test('late at night, a day without a time does not become the next one', () => {
  const first = text => { const at = new Date(load().readReminder(text, new Date(2026, 11, 21, 23, 30)).at); return [at.getDate(), at.getHours(), at.getMinutes()] };
  assert.deepEqual(first('lixo hoje'), [21, 23, 59]);
  assert.deepEqual(first('lixo toda segunda'), [28, 9, 0]);
  assert.deepEqual(first('remédio todo dia'), [22, 9, 0]);
});

test('an urgent one left for the list still returns', () => {
  const { newReminder, pass, flashed, A, clock } = load();
  newReminder({ title: 'a', level: 'urgent', at: clock.now }); pass(0);
  A.reminders(); pass(4 * MINUTE);
  assert.equal(flashed.length, 1);
  pass(MINUTE);
  assert.equal(flashed.length, 2);
});
