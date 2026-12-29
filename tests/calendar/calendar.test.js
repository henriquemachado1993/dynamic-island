const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const FILES = ['records.js', 'reminder-words.js', 'reminders.js', 'reminder-notice.js', 'reminder-list.js', 'reminder-form.js', 'calendar-days.js', 'month-grid.js', 'event-choices.js', 'day-agenda.js', 'event-form.js', 'calendar-page.js'];
const NAMES = ['readReminder', 'reminders', 'newReminder', 'lookAtReminders', 'dueReminders', 'entriesOf', 'calendarPage', 'earlyThatFits', 'dayInView', 'shownTime', 'dueTime', 'isLate', 'reminderRow', 'dueCard', 'LEAVE_PAGE', 'TAB_WIDTHS', 'HOLDS_OPEN', 'draft: () => eventDraft'];
const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const local = (...parts) => new Date(...parts).getTime();
/* Tuesday, December 29 2026, 10:00 */
function load({ tabOn = () => true } = {}) {
  const clock = { now: local(2026, 11, 29, 10) }, heard = { keydown: [], input: [], focusout: [] }, island = { pause: 0 }, saved = {};
  class FakeDate extends Date { constructor(...given) { super(...(given.length ? given : [clock.now])) } static now() { return clock.now } }
  const S = { exp: 'hub', tab: 'now', note: null }, A = {};
  const known = {
    Date: FakeDate, S, A, P: {}, H: {}, V: {}, N: {}, RANK: {}, EACH_COUNTS: new Set(), SENT_AWAY: {}, SWITCHED: {}, TAB_BADGES: {}, TAB_WIDTHS: {}, PAGE_INSIDE: {}, HOLDS_OPEN: [], summary: {}, waiting: [], CARD_WIDTH: 640, DAY_MS: DAY,
    cfg: { remindsound: true }, tabOn, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: act => `<button data-do="${act}">`, C: String, hub: () => '', note: String, toggle: () => '', p2: n => String(n).padStart(2, '0'), lowerFirst: text => text[0].toLowerCase() + text.slice(1),
    locale: () => 'pt-BR', dateText: (date, parts) => date.toLocaleString('pt-BR', { hourCycle: 'h23', ...parts }), daysAgo: time => Math.round((new Date(clock.now).setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / DAY),
    crypto: globalThis.crypto, load: (name, usual) => saved[name] ?? usual, store: (name, value) => { saved[name] = value }, document: { addEventListener: (event, act) => heard[event]?.push(act) }, draw() {}, allowed: () => true, parseTimer: () => null, view: { querySelector: () => null },
    setTimeout: (run, pause) => { island.pause = pause; return 1 }, clearTimeout() {}, invoke: async () => {}, flash(k, ms, data) { S.note = { k, ms, data } }, next() { S.note = null }
  };
  const page = loadScripts(FILES, known, NAMES);
  const type = (event, name, value, key) => { const target = { dataset: { text: name }, value, blur() {} }; heard[event].forEach(act => act({ key, target })) };
  return { ...page, S, A, clock, island, type, pass(ms) { clock.now += ms; page.lookAtReminders() } };
}
const day = (month, date) => new Date(2026, month - 1, date);
const times = entries => [...entries].map(({ time }) => new Date(time).getHours());

test('from when to when is read as it is written', () => {
  const { readReminder } = load(), read = text => { const { title, at, lasts } = readReminder(text); return [title, at && new Date(at).getHours(), lasts] };
  const cases = {
    'dentista 15h às 16h': ['dentista', 15, 60], 'reunião das 14 às 15h30': ['reunião', 14, 90], 'curso das 14 às 16 amanhã': ['curso', 14, 120], 'aula sexta 19:00-20:30': ['aula', 19, 90],
    'meeting from 9 to 5': ['meeting', 9, 480], 'call 3 to 4pm': ['call', 15, 60], 'lunch 11 to 1pm': ['lunch', 11, 120], 'festa 22h até 2h': ['festa', 22, 240], 'jantar 8h às 10h da noite': ['jantar', 20, 120],
    'pagar dia 5 às 16h': ['pagar', 16, 0], 'reunião sala 3 às 16h': ['reunião sala 3', 16, 0], 'comprar 2 a 3 pães': ['comprar 2 a 3 pães', null, 0], 'dentista 15h': ['dentista', 15, 0]
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(read(text), expected, text);
});

test('what is written on a day goes to that day, unless it says another', () => {
  const { A, type, reminders, dayInView } = load(), write = text => { type('keydown', 'newevent', text, 'Enter'); const { at } = reminders.all().at(-1); return [new Date(at).getDate(), new Date(at).getHours()] };
  A.calday(+day(12, 31));
  assert.deepEqual(write('ceia 20h'), [31, 20]);
  assert.deepEqual(write('gelo'), [31, 9]);
  assert.deepEqual(write('dentista amanhã 15h'), [30, 15]);
  assert.equal(dayInView().getDate(), 30);
  A.caltoday();
  assert.deepEqual(write('luz 9h'), [30, 9]);
});

test('an event calls before it starts, keeps its own hour, and is late only when it is over', () => {
  const { newReminder, pass, S, dueTime, shownTime, isLate, reminderRow, dueCard, reminders, A, clock } = load(), at = clock.now + 2 * HOUR;
  const { id } = newReminder({ title: 'a', level: 'attention', at, early: 60, lasts: 30 }), event = () => reminders.find(id);
  assert.deepEqual([dueTime(event()), shownTime(event())], [at - HOUR, at]);
  pass(59 * MINUTE); assert.equal(S.note, null);
  pass(MINUTE); assert.equal(S.note.k, 'remind');
  assert.match(dueCard(event()), /event\.begins hoje, 12:00–12:30/);
  assert.doesNotMatch(reminderRow(event()), / late/);
  A.putoff(`${id},10`);
  assert.equal(shownTime(event()), at);
  pass(90 * MINUTE);
  assert.ok(isLate(event()));
});

test('a normal event is finished by itself when it is over, so a weekly one calls again', () => {
  const { newReminder, pass, S, reminders, clock, island } = load(), at = clock.now + HOUR;
  const weekly = newReminder({ title: 'a', at, lasts: 60, repeat: 'weekly' }), firm = newReminder({ title: 'b', at, lasts: 60, level: 'attention' }), plain = newReminder({ title: 'c', at });
  pass(HOUR);
  assert.equal(reminders.find(weekly.id).at, at);
  assert.ok(island.pause >= 30000);
  pass(HOUR);
  assert.equal(reminders.find(weekly.id).at, at, 'its notice is still on screen');
  S.note = null; pass(MINUTE);
  assert.equal(reminders.find(weekly.id).at, at + 7 * DAY);
  assert.deepEqual([reminders.find(firm.id).doneAt, reminders.find(plain.id).doneAt], [null, null]);
});

test('one that repeats is on every day of its own, and only the next one can be finished', () => {
  const { newReminder, entriesOf, A, calendarPage } = load(), { id } = newReminder({ title: 'a', at: local(2026, 11, 29, 19), repeat: 'weekly' });
  newReminder({ title: 'b', at: local(2026, 11, 31, 9), repeat: 'monthly' }); newReminder({ title: 'c', at: local(2020, 0, 1, 7), repeat: 'workdays' });
  assert.deepEqual(times(entriesOf(day(12, 29))), [7, 19]);
  assert.deepEqual(times(entriesOf(new Date(2027, 0, 5))), [7, 19]);
  assert.deepEqual(times(entriesOf(new Date(2027, 1, 28))), [9]);
  assert.deepEqual(times(entriesOf(new Date(2027, 0, 2))), []);
  A.finish(id);
  assert.equal([...entriesOf(day(12, 29))].at(-1).place, 'gone');
  A.cal(); A.calday(+new Date(2027, 0, 12));
  assert.doesNotMatch(calendarPage(), new RegExp(`finish:${id}`));
  A.calday(+new Date(2027, 0, 5));
  assert.match(calendarPage(), new RegExp(`finish:${id}`));
});

test('the month always has six weeks, with a dot for what is still to do', () => {
  const { newReminder, calendarPage, A } = load(), { id } = newReminder({ title: 'a', level: 'urgent', at: local(2026, 11, 30, 15) });
  A.cal();
  for (let i = 0; i < 14; i++) { assert.equal(calendarPage().match(/class="day[ "]/g).length, 42); A.month(1) }
  A.caltoday();
  assert.match(calendarPage(), /30<span class="dots"><u class="urgent">/);
  A.finish(id);
  assert.doesNotMatch(calendarPage(), /class="dots"/);
});

test('an event is written in the form, on the day picked beside it', () => {
  const { A, type, reminders, draft, HOLDS_OPEN, calendarPage } = load();
  A.cal(); A.newevent(); assert.ok(HOLDS_OPEN[0]());
  assert.deepEqual([...draft().clock], [11, 0]);
  type('input', 'eventtitle', '<b>Dentista'); type('focusout', 'eventclock', '15h30'); type('focusout', 'eventuntil', '16:15');
  A.eventearly('30'); A.eventset('level=urgent'); A.eventset('repeat='); A.calday(+day(12, 30));
  assert.doesNotMatch(calendarPage(), /<b>Dentista/);
  A.saveevent();
  const [{ title, at, lasts, early, level }] = reminders.all();
  assert.deepEqual([title, at, lasts, early, level], ['<b>Dentista', local(2026, 11, 30, 15, 30), 45, 30, 'urgent']);
  assert.equal(draft(), null);
  assert.ok(!HOLDS_OPEN[0]());
});

test('another start takes the end along', () => {
  const { A, type, draft } = load(), until = () => [...draft().until];
  A.cal(); A.newevent(); type('focusout', 'eventclock', '17h'); assert.deepEqual(until(), [18, 0]);
  type('focusout', 'eventuntil', '17:40'); type('focusout', 'eventclock', '23h30'); assert.deepEqual(until(), [0, 10]);
});

test('an hour that is gone or cannot be read is not saved', () => {
  const { A, type, reminders, draft } = load();
  A.cal(); A.newevent(); type('focusout', 'eventclock', '9h'); A.saveevent();
  assert.equal(draft().problem, 'event.gone');
  type('focusout', 'eventclock', 'cedo'); A.saveevent();
  assert.equal(draft().problem, 'event.wrong_clock');
  assert.equal(reminders.all().length, 0);
  type('focusout', 'eventclock', '11h'); type('focusout', 'eventuntil', ''); A.saveevent();
  assert.equal(reminders.all()[0].lasts, 0);
});

test('changing only the name keeps the repetition and the notice put off, and another hour starts them over', () => {
  const { A, type, reminders, newReminder, clock } = load(), at = clock.now + DAY, startsAt = at - 28 * DAY;
  const { id } = newReminder({ title: 'a', note: 'n', at, startsAt, repeat: 'weekly', early: 10, putOff: at + HOUR });
  A.editevent(id); type('input', 'eventtitle', 'b'); A.saveevent();
  const { title, note, startsAt: kept, putOff } = reminders.find(id);
  assert.deepEqual([title, note, kept, putOff], ['b', 'n', startsAt, at + HOUR]);
  A.editevent(id); type('focusout', 'eventclock', '12h'); A.saveevent();
  const moved = reminders.find(id);
  assert.deepEqual([moved.startsAt, moved.putOff], [moved.at, null]);
});

test('told to call too early, it takes the longest that still fits', () => {
  const { earlyThatFits, clock } = load(), fits = (early, minutes) => earlyThatFits(early, clock.now + minutes * MINUTE);
  assert.deepEqual([fits(60, 20), fits(60, 5), fits(10, 20), fits(1440, 90)], [10, 0, 10, 60]);
});

test('a day that is gone takes nothing new, and going back closes one thing at a time', () => {
  const { A, calendarPage, LEAVE_PAGE, TAB_WIDTHS } = load();
  A.cal(); assert.match(calendarPage(), /newevent/); assert.equal(TAB_WIDTHS.now(), 640);
  A.calday(+day(12, 28)); assert.doesNotMatch(calendarPage(), /newevent/);
  A.caltoday(); A.newevent();
  assert.ok(LEAVE_PAGE.now()); assert.match(calendarPage(), /data-text="newevent"/);
  assert.ok(LEAVE_PAGE.now()); assert.equal(TAB_WIDTHS.now(), 460);
  assert.ok(!LEAVE_PAGE.now());
});

test('with the reminders off only the month is left', () => {
  const { A, calendarPage, TAB_WIDTHS } = load({ tabOn: () => false });
  A.cal();
  assert.doesNotMatch(calendarPage(), /newevent|calday/);
  assert.equal(TAB_WIDTHS.now(), 460);
});
