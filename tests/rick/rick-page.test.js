const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ on = true, minds = ['claude'], isHere = true, broken = '' } = {}) {
  const opened = [], known = {
    A: { sub(page) { known.S.sub = page }, tab(tab) { known.S.tab = tab; known.S.sub = '' } }, P: {}, SUB: {}, S: { sub: 'rick' }, TAB_WIDTHS: {}, TAB_SHOWN: {}, CARD_WIDTH: 640, cfg: { rick: { on, voice: { speaks: true } } },
    saveRick: change => Object.assign(known.cfg.rick, change), tr: key => key, I: name => `<i ${name}>`, bt: String, fix: (act, name) => ({ act, name }), fixButton: ({ act, name }) => `<button data-do="${act}">${name}</button>`,
    mindsInUse: () => minds.map(id => ({ id })), mindsReady: () => minds.map(id => ({ id })), mindName: String, hearingSummary: () => broken || 'hearing', speakingSummary: () => 'Vera', voiceBroken: broken, voicePercent: null, shortcutRow: name => `[shortcut ${name}]`, ballButton: String, orb: () => ''
  };
  const loaded = loadScripts(['rick-page.js', 'rick-settings.js'], known, ['RICK_PARTS', 'RICK_MENU', 'openRickPart', 'foldRow']);
  const missing = { rickai: !minds.length, rickhear: !!broken }, offered = { rickhear: !isHere && !broken };
  for (const page of Object.keys(loaded.RICK_MENU)) loaded.RICK_PARTS[page] ??= { draw: () => `(${page})`, opens: () => opened.push(page), isMissing: () => !!missing[page], isOffered: () => !!offered[page] };
  return { ...known, ...loaded, opened, page: () => known.SUB[known.S.sub]() };
}

test('every part has its place at the side, and only his page is wide', () => {
  const { page, S, SUB, RICK_MENU, TAB_WIDTHS } = load();
  for (const name of Object.keys(RICK_MENU)) { S.sub = name; assert.match(page(), new RegExp(`"sub:${name}" aria-current="page"`)); assert.equal(TAB_WIDTHS.set(), 640) }
  assert.deepEqual(Object.keys(SUB), Object.keys(RICK_MENU));
  S.sub = '';
  assert.equal(TAB_WIDTHS.set(), 460);
});

test('the first part asks for one step at a time, and marks it at the side', () => {
  assert.match(load({ minds: [], isHere: false }).page(), /start_no_ai[^]*"sub:rickai">check\.choose/);
  assert.match(load({ isHere: false }).page(), /start_written[^]*rick\.optional[^]*"sub:rickhear">rick\.voice_download/);
  assert.doesNotMatch(load({ isHere: false }).page(), /<i alert>/, 'who only types is missing nothing');
  assert.match(load({ broken: 'no Visual C++' }).page(), /no Visual C\+\+[^]*"sub:rickhear">check\.solve/);
  assert.match(load().page(), /start_ready/);
  assert.doesNotMatch(load().page(), /<i alert>/);
});

test('turned off, nothing is read and nothing can be opened but the switch', () => {
  const { A, page, opened } = load({ on: false });
  A.sub('rickai');
  assert.deepEqual(opened, []);
  assert.match(page(), /rick\.is_off/);
  assert.doesNotMatch(page(), /\(rickai\)/);
  A.rickon();
  assert.deepEqual(opened, ['rickai']);
  assert.match(page(), /\(rickai\)/);
});

test('going to another part leaves no question or fold open', () => {
  const { A, S, foldRow, openRickPart } = load(), fold = () => foldRow('keys', '', '', () => 'inside');
  A.rickfold('keys'); S.confirming = 'delete-hearing';
  assert.match(fold(), /inside/);
  openRickPart('rickhear');
  assert.doesNotMatch(fold(), /inside/);
  assert.deepEqual([S.exp, S.tab, S.sub, S.confirming], ['hub', 'set', 'rickhear', '']);
});
