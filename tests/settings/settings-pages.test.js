const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

test('a page of the settings opens at its top, whatever was scrolled before', () => {
  const pane = { scrollTop: 300 }, A = {}, S = { sub: '' };
  loadScripts(['settings.js'], { A, S, P: {}, cfg: {}, view: { querySelector: () => pane } }, ['SUB']);
  A.sub('tabs');
  assert.deepEqual([pane.scrollTop, S.sub], [0, 'tabs']);
});

const text = (key, blanks) => key + (blanks?.n != null ? ` ${blanks.n}/${blanks.total}` : '');
function loadNotices({ off = [], inUse = ['vol', 'output', 'rain'] } = {}) {
  const known = {
    A: {}, S: {}, SUB: {}, cfg: { off, quiet: { on: false } }, noticesInUse: () => inUse, tabOn: () => true, tr: text, I: () => '', back: () => '',
    toggle: (label, on, act) => `[${act} ${on}]`, step: () => ''
  };
  return { ...known, ...loadScripts(['notice-settings.js'], known, ['NOTICE_GROUPS', 'noticeSummary']) };
}

test('every notice has its place in one group', () => {
  const listed = JSON.parse(readSource('settings.js').match(/const NOTICES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert.deepEqual(Object.values(loadNotices().NOTICE_GROUPS).flat().sort(), listed.sort());
});

test('notices are in groups that open one at a time, and a group with nothing in use is not shown', () => {
  const { A, SUB } = loadNotices({ off: ['output'] });
  assert.doesNotMatch(SUB.notices(), /\[notice:|notices\.agents/);
  assert.match(SUB.notices(), /notices\.devices<\/span><small>settings\.some_notices 0\/1/);
  A.noticegroup('computer');
  assert.match(SUB.notices(), /\[notice:vol true\]/);
  A.noticegroup('news');
  assert.doesNotMatch(SUB.notices(), /notice:vol/);
  A.noticegroup('news');
  assert.doesNotMatch(SUB.notices(), /\[notice:/);
});

function loadHome({ problems = 0, ...S } = {}) {
  const known = {
    A: {}, S: { sub: '', ...S }, SUB: {}, H: {}, TAB_SHOWN: {}, cfg: { pos: 'top', side: 'center', acc: '#ff8a66', keys: null },
    auto: false, findings: {}, checks: () => Array(problems).fill({ state: 'missing' }), toSolve: () => true, checkSummary: () => 'to solve',
    tr: text, esc: String, I: () => '', back: () => '', isNotch: () => false, themeName: () => '', themeInUse: () => '', themeRows: () => '', colorRow: () => '', spotName: () => 'top', orderedTabs: () => [1, 2], codes: () => false,
    noticeSummary: () => '', rickSummary: () => '', gamesSummary: () => '', languageRow: () => '', shortcutsSummary: () => '', captureSummary: () => '', toggle: () => '', checkupRow: () => '', welcomeAgainRow: () => '', versionRow: () => '[news]', logRow: () => '', updateRows: () => '[updates]', updateHint: () => '', appVersion: '1.0.0', newsDot: () => '', updateAlert: () => ''
  };
  return { ...known, ...loadScripts(['settings-pages.js'], known, ['SUB']) };
}

test('the first page is eight categories, and a problem rises above them', () => {
  const calm = loadHome().H.set();
  assert.deepEqual(calm.match(/sub:[a-z]+/g), ['sub:rick', 'sub:look', 'sub:notices', 'sub:tabs', 'sub:games', 'sub:capture', 'sub:keys', 'sub:general']);
  assert.doesNotMatch(calm, /data-do="checkup"/);
  const page = loadHome({ problems: 1 }).H.set();
  assert.ok(page.indexOf('data-do="checkup"') < page.indexOf('sub:look'));
});

test('quitting asks first, and the question is forgotten with the tab', () => {
  const { A, SUB, TAB_SHOWN } = loadHome();
  assert.doesNotMatch(SUB.general(), /data-do="quit"/);
  A.askquit();
  assert.match(SUB.general(), /data-do="quit"/);
  TAB_SHOWN.set(true);
  assert.doesNotMatch(SUB.general(), /data-do="quit"/);
});

test('the general page keeps the versions together, and leaves quitting for last', () => {
  const page = loadHome().SUB.general();
  assert.ok(page.indexOf('[updates]') < page.indexOf('[news]') && page.indexOf('[news]') < page.indexOf('settings.help') && page.indexOf('settings.help') < page.indexOf('data-do="askquit"'));
});
