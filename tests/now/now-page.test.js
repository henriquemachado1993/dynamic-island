const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const NOON = +new Date(2026, 11, 22, 12), hour = 3600000;
function load(happens = {}) {
  const finished = [];
  const known = {
    cfg: { rick: { on: false } }, ballButton: () => '[ball]', orb: () => '',
    A: { finish: id => finished.push(id) }, H: {}, S: {}, TAB_SHOWN: { now() {} }, Date: class extends Date { static now() { return NOON } },
    tape: null, sys: null, timers: [], watch: null, playing: null, busyAgents: () => [], pullInFront: () => undefined, dueReminders: () => [], remindersOn: () => true, reminders: { all: () => [] },
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, T: String, bt: act => `<button data-do="${act}">`, agentSign: agent => `<sign ${agent}>`, brandLogo: String, BRAND_NAMES: { claude: 'Claude' },
    agentName: ({ title }) => title, doingNow: () => 'doing', ring: String, nameOf: ({ name }) => name, cover: () => '', inUse: () => '', appIcon: () => '', pullState: () => ['', '', 'checks'], undoRow: () => '[undo]',
    dueTime: ({ at }) => at, shownTime: ({ at }) => at, shownWhen: ({ at }) => 'At ' + new Date(at).getHours(), isPending: ({ doneAt }) => !doneAt, isSameDay: (a, b) => new Date(a).toDateString() === new Date(b).toDateString(), whenText: time => 'At ' + new Date(time).getHours(), lowerFirst: text => text[0].toLowerCase() + text.slice(1),
    weather: null, weatherError: false, weatherBlocked: () => false, usage: null, tabOn: () => false, showCal: false, isVideo: media => !!media.source, mediaNames: ({ title, artist }) => ({ title, by: artist }), skipButton: by => `<button data-do="skip:${by}">`, SKIP_SECONDS: 10, now: () => '', calendarPage: () => '[calendar]', askLine: () => '[ask]', switchRows: () => '[switches]', actions: () => '[actions]', lead: () => undefined, ...happens
  };
  return { ...known, finished, ...loadScripts(['now-rows.js', 'now-page.js'], known, ['nextReminder', 'happening']) };
}
const due = { id: 'r', title: '<pay>', level: 'attention', at: NOON - hour }, asking = { id: 'a', agent: 'claude', title: 'coupons', asks: [{}] }, working = { id: 'w', agent: 'claude', title: 'chart', asks: [] };
const timer = { id: 4, name: 'tea', end: 1 }, media = { title: 'song', artist: 'band', playing: true };
const everything = { dueReminders: () => [due], busyAgents: () => [working, asking], timers: [timer], sys: { media, downloading: [['a.zip', 1]], mic_app: { name: 'Meet' } }, playing: { name: 'Hades' } };

test('what needs the user comes first, and before the controls', () => {
  const { H, happening } = load(everything);
  assert.deepEqual([...happening()].map(({ kind }) => kind), ['remind', 'agent', 'timer', 'music', 'agent', 'down', 'game', 'mic']);
  const page = H.now();
  assert.ok(page.indexOf('&lt;pay>') < page.indexOf('coupons') && page.indexOf('coupons') < page.indexOf('[ask]') && page.indexOf('[ask]') < page.indexOf('[switches]'));
});

test('with Rick on, his ball takes the place of the line that is typed', () => {
  const page = load({ cfg: { rick: { on: true } } }).H.now();
  assert.match(page, /\[ball]/);
  assert.doesNotMatch(page, /\[ask]/);
  assert.doesNotMatch(load().H.now(), /\[ball]/);
});

test('three rows are shown, the rest behind one line, folded again when the tab is left', () => {
  const { H, A, TAB_SHOWN } = load(everything), rows = () => H.now().match(/row live/g).length;
  assert.equal(rows(), 3);
  assert.match(H.now(), /now\.more 5 now\.kind_music, now\.kind_agent, now\.kind_down, now\.kind_game, now\.kind_mic/);
  A.showall();
  assert.equal(rows(), 8);
  TAB_SHOWN.now(false);
  assert.equal(rows(), 3);
  assert.doesNotMatch(load({ timers: [timer] }).H.now(), /more-line/);
});

test('each row acts on what it shows', () => {
  const { H, A, S } = load(everything);
  A.showall();
  for (const act of ['putoff:r,10', 'finishhere:r', 'seeagent:a', 'tpause:4', 'cmd:toggle', 'cmd:next']) assert.ok(H.now().includes(`data-do="${act}"`), act);
  A.seeagent('a');
  assert.deepEqual([S.exp, S.agentId], ['agent', 'a']);
});

test('what was paused stays, to be continued', () => {
  const { H } = load({ timers: [{ ...timer, end: 0 }], watch: { acc: 5, start: 0 }, sys: { media: { ...media, playing: false } } });
  assert.match(H.now(), /now\.stopped_at.*data-do="swtoggle".*now\.paused/s);
});

test('a reminder finished here can be taken back until the tab is left', () => {
  const { H, A, TAB_SHOWN, finished } = load();
  assert.doesNotMatch(H.now(), /\[undo]/);
  A.finishhere('r');
  assert.deepEqual(finished, ['r']);
  assert.match(H.now(), /\[undo]/);
  TAB_SHOWN.now(false);
  assert.doesNotMatch(H.now(), /\[undo]/);
});

test('next is the nearest reminder still to come today', () => {
  const list = [{ id: 1, at: NOON + 5 * hour }, { id: 2, at: NOON + 2 * hour }, { id: 3, at: NOON - hour }, { id: 4, at: NOON + 20 * hour }, { id: 5, at: NOON + hour, doneAt: 1 }, { id: 6, at: null }];
  assert.equal(load({ reminders: { all: () => list } }).nextReminder().id, 2);
  assert.equal(load({ reminders: { all: () => list.slice(2) } }).nextReminder(), undefined);
  assert.equal(load({ reminders: { all: () => list }, remindersOn: () => false }).nextReminder(), undefined);
});

test('the calendar takes the place of everything below the time', () => {
  const page = load({ ...everything, showCal: true }).H.now();
  assert.match(page, /\[calendar]/);
  assert.doesNotMatch(page, /row live|\[ask]/);
});

test('without the weather it says why, and offers to turn it on only when it is off', () => {
  const corner = more => load({ tabOn: () => true, cfg: { rick: { on: false }, forecast: true }, ...more }).H.now();
  assert.match(corner(), /weather\.loading/);
  assert.match(corner({ weatherError: true }), /now\.no_weather/);
  assert.match(corner({ weatherError: true, weatherBlocked: () => true }), /now\.no_location/);
  assert.match(corner({ cfg: { rick: { on: false }, forecast: false } }), /now\.enable_weather/);
});

test('the limit of the plan is shown only after something was used', () => {
  const plan = percent => load({ lead: () => ({ percent, label: 'Current session' }), mark: () => '', label: String, shareBar: String, shareText: String }).H.now();
  assert.doesNotMatch(plan(0), /row plan/);
  assert.match(plan(3), /row plan/);
});

test('a video goes forward some seconds, where a song goes to the next', () => {
  const actsOf = more => load({ sys: { media: { ...media, ...more } } }).happening().find(({ open }) => open === 'show:music').acts;
  assert.match(actsOf({}), /cmd:next/);
  assert.match(actsOf({ source: 'hbomax', can_seek: true }), /skip:10/);
  assert.doesNotMatch(actsOf({ source: 'twitch' }), /cmd:next|skip:/);
});
