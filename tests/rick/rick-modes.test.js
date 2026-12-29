const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
const SECONDS = { '15m': 900, '30m': 1800, '1h': 3600, '1d': 86400, always: null };
async function load({ rick = { mode: 'auto', mayUnlimited: true }, left = { is_on: false, seconds: null } } = {}) {
  const sent = [], flashed = [], waits = [];
  const known = {
    lookInUse: () => 'lights', isVividLook: look => look !== 'lights', openRickPart: page => { known.opened = page }, A: {}, N: {}, S: { note: null }, RICK_PARTS: {}, cfg: { rick }, saveRick: change => Object.assign(rick, change), draw() {}, next() { known.S.note = null }, clearTimeout() {},
    setTimeout: (act, ms) => waits.push([act, ms]), flash: kind => flashed.push(kind), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), I: String,
    asInk: String, orb: mode => `(${mode})`, choiceOf: (act, options, chosen) => options.map(([value]) => `[${act}:${value}${value === chosen ? ' chosen' : ''}]`).join(''), rowSaying: (...texts) => texts.join(' '), fix: act => act, fixButton: act => `[${act}]`, partTitle: () => '', inCard: String, foldRow: (name, title) => `[${name}] ${title}`,
    async invoke(command, given) {
      sent.push(given ? `${command} ${given.lasts}` : command);
      if (command === 'rick_free_on') left = { is_on: true, seconds: SECONDS[given.lasts] };
      if (command === 'rick_free_off') left = { is_on: false, seconds: null };
      return left;
    }
  };
  const loaded = loadScripts(['mode-colors.js', 'rick-modes.js', 'mode-table.js'], known, ['isFree', 'modeTable', 'MODE_ANSWERS']);
  await tick(); sent.length = 0;
  return { ...known, ...loaded, known, rick, sent, flashed, waits, page: () => known.RICK_PARTS.rickask.draw(), ends() { left = { is_on: false, seconds: null } } };
}

test('the first time comes with a warning, and lasts fifteen minutes', async () => {
  const { A, rick, sent, page, isFree } = await load({ rick: { mode: 'auto', mayUnlimited: false } });
  assert.doesNotMatch(page(), /rickmode:free|freefor/);
  A.freewarn();
  assert.match(page(), /rick\.free_title/);
  A.freeyes(); await tick();
  assert.deepEqual([rick.mayUnlimited, isFree(), ...sent], [true, true, 'rick_free_on 15m']);
  assert.match(page(), /rick\.free_left 15/);
});

test('the time chosen is the one asked for, and counts from now when it is on', async () => {
  const { A, sent, page, isFree } = await load();
  A.freefor('1h');
  assert.deepEqual([isFree(), sent.length], [false, 0]);
  assert.doesNotMatch(page(), /freefor/);
  A.rickmode('free'); await tick();
  A.freefor('1d'); await tick();
  assert.deepEqual(sent, ['rick_free_on 1h', 'rick_free_on 1d']);
  assert.match(page(), /freefor:1d chosen.*/);
  assert.match(page(), /rick\.free_left_hours 24/);
  A.rickmode('manual'); await tick();
  assert.deepEqual([sent.at(-1), isFree()], ['rick_free_off', false]);
});

test('without a limit is warned about on its own, and shows no end', async () => {
  const { A, rick, sent, page, isFree, waits } = await load();
  A.freefor('always');
  assert.match(page(), /rick\.free_always_title/);
  A.freenot();
  assert.deepEqual([rick.freeFor, sent.length], [undefined, 0]);
  A.freefor('always'); A.freealways(); await tick();
  assert.deepEqual([rick.freeFor, isFree(), waits.length, ...sent], ['always', true, 0, 'rick_free_on always']);
  assert.match(page(), /rick\.free_no_end/);
});

test('it says when it ended, once Rust agrees, and can go on', async () => {
  const { A, S, flashed, waits, ends, sent, isFree } = await load();
  A.rickmode('free'); await tick();
  const [ranOut, ms] = waits.at(-1);
  assert.ok(ms >= 900000);
  await ranOut();
  assert.deepEqual([flashed.length, isFree()], [0, true]);
  ends(); await ranOut();
  assert.deepEqual([[...flashed], isFree()], [['freeover'], false]);
  S.note = { k: 'freeover' }; A.freeagain(); await tick();
  assert.deepEqual([S.note, sent.at(-1), isFree()], [null, 'rick_free_on 15m', true]);
});

test('left on before the island closed, it shows that it is on', async () => {
  const { isFree, page } = await load({ left: { is_on: true, seconds: null } });
  assert.ok(isFree());
  assert.match(page(), /rick\.free_no_end/);
});

test('what each mode allows is folded under the modes, with an answer for each of them', async () => {
  const { page, modeTable, MODE_ANSWERS } = await load();
  assert.match(page(), /\[modetable\] rick\.table/);
  for (const [kind, answers] of Object.entries(MODE_ANSWERS)) assert.equal(answers.split(' ').length, 5, kind);
  assert.match(modeTable(), /class="in-use">rick\.mode_auto/);
  const { LANGUAGES } = loadScripts(['i18n.js', 'pt.js', 'en.js'], { cfg: {}, navigator: { languages: [] } }, ['LANGUAGES']);
  for (const [, key] of modeTable().matchAll(/(rick\.\w+)/g)) for (const texts of Object.values(LANGUAGES)) assert.ok(texts[key], key);
});

test('whoever had the mode without questions is told once of the new one, and accepts it again', async () => {
  const { rick, flashed, page, A, known } = await load({ rick: { mode: 'auto', mayFree: true, mayUnlimited: false } });
  assert.deepEqual([[...flashed], rick.mayFree], [['freechanged'], undefined]);
  assert.doesNotMatch(page(), /rickmode:free/);
  assert.match(page(), /\[freewarn\]/);
  A.seemodes();
  assert.equal(known.opened, 'rickask');
  assert.equal((await load()).flashed.length, 0);
});
