const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const MINUTE = 60000;
function load() {
  const heard = {}, flashed = [], asked = [];
  const known = {
    cfg: { hidden: [], tabs: [], github: true }, TABS: [['claude', '']], SUB: {}, S: {}, A: {}, P: {}, N: {}, V: {}, H: {}, TAB_BADGES: {}, TAB_WIDTHS: {}, CARD_WIDTH: 640, values: {}, summary: {}, NOTICES: [], waiting: [],
    tr: (key, blanks) => key + (blanks?.n ?? ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: action => '<button data-do="' + action + '">', T: String, C: String, hub: () => '', brandLogo: () => '', locale: () => 'pt-BR',
    store() {}, draw() {}, next() {}, setTimeout() {}, setInterval: (tick, pause) => { heard.minute = tick; heard.pause = pause }, load: () => [], invoke: async (command, given) => { asked.push([command, given]); return command !== 'github_rerun' }, listen: (event, hear) => { heard[event] = hear }, flash: (kind, _, data) => flashed.push([kind, data.url])
  };
  return { ...known, heard, flashed, asked, ...loadScripts(['modules.js', 'github-news.js', 'github.js', 'github-card.js'], known, ['githubNews', 'followChecks', 'pullInFront', 'pullState', 'githubCard']) };
}
const checks = (done, total, failed = 0, failed_runs = []) => ({ done, total, failed, failed_runs });
const STARTED = Date.now(), minutesAgo = minutes => new Date(STARTED - minutes * MINUTE).toISOString();
const mention = (id, minutes = 5) => ({ id, at: minutesAgo(minutes), reason: 'mention', repository: 'a/shop', title: 't', url: 'mention ' + id });
const pull = (url, more = {}) => ({ url, asked_at: minutesAgo(5), number: 1, title: 'New cart', repository: 'a/shop', author: 'ana', draft: false, conflicts: false, review: '', checks: checks(0, 0), ...more });
const reading = more => ({ mine: [], waiting: [], inbox: [], error: null, ...more });

test('the first reading is not news; what comes later is told once', () => {
  const { heard, flashed } = load();
  heard.github(reading({ waiting: [pull('old')], mine: [pull('m', { checks: checks(1, 3) })] }));
  assert.deepEqual(flashed, []);
  const later = reading({ waiting: [pull('old'), pull('new')], mine: [pull('m', { checks: checks(3, 3, 1) })], inbox: [mention('1'), { ...mention('2'), reason: 'subscribed' }] });
  heard.github(later); heard.github(structuredClone(later));
  assert.deepEqual(flashed, [['review', 'new'], ['cifailed', 'm'], ['mention', 'mention 1']]);
});

test('failing to read the notifications once does not make the old ones news', () => {
  const { heard, flashed, githubCard } = load(), known = [mention('1'), mention('2')];
  heard.github(reading({ inbox: known })); heard.github(reading({ inbox: null }));
  assert.match(githubCard(), /github\.notifications/);
  heard.github(reading({ inbox: known }));
  assert.deepEqual(flashed, []);
});

test('the first notifications read are not news, even after a reading without them', () => {
  const { heard, flashed } = load();
  heard.github(reading({ inbox: null })); heard.github(reading({ inbox: [mention('1')] }));
  assert.deepEqual(flashed, []);
  heard.github(reading({ inbox: [mention('1'), mention('2')] }));
  assert.deepEqual(flashed, [['mention', 'mention 2']]);
});

test('an old notification that enters the list is not announced', () => {
  const { heard, flashed } = load();
  heard.github(reading({ inbox: [mention('1')] })); heard.github(reading({ inbox: [mention('30', 3 * 24 * 60)] }));
  assert.deepEqual(flashed, []);
});

test('a later comment does not repeat the mention', () => {
  const { heard, flashed } = load();
  heard.github(reading({ inbox: [mention('1', 60)] })); heard.github(reading({ inbox: [mention('1', 1)] }));
  assert.deepEqual(flashed, []);
});

test('a review that leaves the list and returns is told once, and again only if asked again', () => {
  const { heard, flashed } = load(), asked = pull('x', { asked_at: minutesAgo(9) });
  for (const waiting of [[], [asked], [], [asked]]) heard.github(reading({ waiting }));
  assert.deepEqual(flashed, [['review', 'x']]);
  heard.github(reading({ waiting: [pull('x')] }));
  assert.equal(flashed.length, 2);
});

test('a minute offline keeps the lists, and coming back repeats nothing', () => {
  const { heard, flashed, githubCard } = load(), known = reading({ waiting: [pull('old')] });
  heard.github(known); heard.github(reading({ error: 'failed' }));
  assert.match(githubCard(), /New cart/);
  heard.github(reading({ waiting: [pull('old')] }));
  assert.deepEqual(flashed, []);
});

test('running checks show, then their result for a moment, and stuck ones leave', () => {
  const { heard, followChecks, pullInFront } = load(), start = Date.now();
  heard.github(reading({ mine: [pull('m', { checks: checks(1, 3) })] }));
  assert.equal(pullInFront(start + MINUTE).url, 'm');
  assert.equal(pullInFront(start + 30 * MINUTE), undefined);
  heard.github(reading({ mine: [pull('m', { checks: checks(3, 3) })] }));
  assert.equal(pullInFront(start + MINUTE).url, 'm');
  assert.equal(pullInFront(start + 5 * MINUTE), undefined);
  followChecks([]);
  assert.equal(pullInFront(start), undefined);
});

test('a finished pull request seen for the first time stays quiet', () => {
  const { heard, pullInFront } = load();
  heard.github(reading({ mine: [pull('m', { checks: checks(3, 3) })] }));
  assert.equal(pullInFront(), undefined);
});

test('the worst about a pull request comes first', () => {
  const { pullState } = load(), said = more => pullState(pull('m', more))[2];
  assert.equal(said({ checks: checks(3, 3, 2), conflicts: true }), 'github.failed_checks2');
  assert.equal(said({ conflicts: true, review: 'APPROVED' }), 'github.conflicts');
  assert.equal(said({ checks: checks(1, 3), review: 'APPROVED' }), 'github.checks_done');
  assert.equal(said({ review: 'REVIEW_REQUIRED' }), 'github.waits_review');
  assert.equal(said({ review: 'APPROVED', checks: checks(3, 3) }), 'github.ready');
});

test('only failed GitHub Actions can run again, and a refusal is shown', async () => {
  const { heard, githubCard, A, asked } = load();
  heard.github(reading({ mine: [pull('m', { checks: checks(3, 3, 1, [42]) }), pull('other', { checks: checks(1, 1, 1) })] }));
  assert.equal(githubCard().match(/data-do="rerun:/g).length, 1);
  A.rerun('m');
  assert.match(githubCard(), /github\.rerunning/);
  await new Promise(setImmediate);
  assert.deepEqual(JSON.parse(JSON.stringify(asked.at(-1))), ['github_rerun', { repository: 'a/shop', runs: [42] }]);
  assert.match(githubCard(), /github\.rerun_refused/);
});

test('titles from GitHub cannot bring HTML, and turned off it forgets everything', () => {
  const { heard, githubCard, A, asked } = load();
  heard.github(reading({ waiting: [pull('m', { title: '<img src=x>' })] }));
  assert.doesNotMatch(githubCard(), /<img/);
  A.githubswitch();
  assert.equal(asked.at(-1)[1].wanted, false);
  heard.github(reading({ waiting: [pull('m')] }));
  assert.match(githubCard(), /github\.invitation/);
});

test('the looks of a pull request are not borrowed from another part of the island', () => {
  const css = require('../load-scripts.js').readSource('style.css'), { pullState } = load();
  const looks = [pull('m', { checks: checks(1, 3) }), pull('m', { checks: checks(1, 1, 1) }), pull('m', { conflicts: true }), pull('m')].map(shown => pullState(shown)[1]);
  for (const look of looks) assert.doesNotMatch(css.match(new RegExp(`\\.${look}\\b[^{]*\\{[^}]*\\}`, 'g')).join(''), /width|background/, look);
});

test('a long title never pushes the repository out of a notice', () => {
  const { heard, N } = load();
  heard.github(reading({}));
  for (const kind of ['review', 'cifailed', 'mention']) assert.match(N[kind](pull('m', { title: 'A very long title' }))[2], /^shop #1 · /, kind);
});

test('with nothing open the card says so once, and stays narrow', () => {
  const { heard, githubCard } = load();
  heard.github(reading({}));
  assert.match(githubCard(), /github\.all_clear/);
  assert.doesNotMatch(githubCard(), /github\.yours/);
});

test('GitHub is asked each minute only while someone waits for it', () => {
  const { heard, asked, S } = load(), ticks = () => { asked.length = 0; heard.minute(); return asked.length };
  assert.equal(heard.pause, MINUTE);
  heard.github(reading({ mine: [pull('m', { checks: checks(3, 3) })] }));
  assert.equal(ticks(), 0);
  Object.assign(S, { exp: 'hub', tab: 'github' });
  assert.equal(ticks(), 1);
  S.exp = null;
  heard.github(reading({ mine: [pull('m', { checks: checks(1, 3) })] }));
  assert.equal(ticks(), 1);
});

test('turned off while something is marked as read, it does not fail', async () => {
  const { heard, A, cfg } = load();
  heard.github(reading({ inbox: [mention('1')] }));
  const marking = A.markread('1');
  cfg.github = true; A.githubswitch();
  await assert.doesNotReject(marking);
});
