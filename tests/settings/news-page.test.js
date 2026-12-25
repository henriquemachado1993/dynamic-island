const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

const entry = (version, date = '2026-12-24') => ({ version, date, pt: { news: [[`novo ${version}`, 'em <Ajustes>']], fixed: ['certo'] }, en: { news: [[`new ${version}`, '']], fixed: ['right'] } });
const NEWS = [entry('next', ''), entry('0.10.0'), entry('0.9.1'), entry('0.9.0'), entry('0.8.0', '2025-12-23')];
function load({ kept = {}, version = '0.10.0', language = 'pt' } = {}) {
  const opened = [], known = {
    VERSION_NEWS: NEWS, appVersion: version, N: {}, SUB: {}, TAB_BADGES: {}, isUpdateHere: false, updateFound: () => known.isUpdateHere, S: { note: null }, A: { sub: page => { known.S.sub = page } }, I: String, back: String, next() { known.S.note = null }, invoke: (command, given) => opened.push(given.address),
    load: (key, other) => kept[key] ?? other, store: (key, value) => { kept[key] = value }, languageInUse: () => language, locale: () => 'pt-BR', esc: text => String(text).replace(/</g, '&lt;'), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''),
    Date: class extends Date { constructor(...given) { super(...(given.length ? given : [2026, 11, 25])) } }
  };
  return { ...known, known, kept, opened, ...loadScripts(['news-page.js'], known, ['oweNews', 'unseenNews', 'versionRow', 'newsBetween', 'changesOf', 'compareWithVersion']), page: () => known.SUB.news() };
}
const unfolded = page => [...page.matchAll(/foldnews:([\d.]+)" aria-expanded="true"/g)].map(([, version]) => version);

test('who skipped versions finds all of them open, once', () => {
  const { A, N, S, TAB_BADGES, kept, oweNews, versionRow, page, known } = load();
  assert.equal(TAB_BADGES.set(), false);
  known.isUpdateHere = true;
  assert.equal(TAB_BADGES.set(), true, 'a version waits to be installed');
  known.isUpdateHere = false;
  oweNews('0.9.0');
  assert.equal(TAB_BADGES.set(), true);
  assert.match(versionRow(), /news-dot/);
  assert.match(N.updated({ version: '0.10.0' }).join(''), /news\.versions 2.*data-do="opennews"/);
  S.note = { k: 'updated' }; A.opennews();
  assert.deepEqual([S.exp, S.tab, S.sub, S.note, TAB_BADGES.set(), kept.newsseenin], ['hub', 'set', 'news', null, false, '']);
  assert.deepEqual(unfolded(page()), ['0.10.0', '0.9.1']);
  assert.doesNotMatch(versionRow(), /news-dot/);
  // Seen, only the version they have comes open.
  A.opennews();
  assert.deepEqual(unfolded(page()), ['0.10.0']);
});

test('two updates without looking add up', () => {
  const { oweNews, unseenNews } = load();
  oweNews('0.8.0'); oweNews('0.9.1');
  assert.deepEqual([...unseenNews()].map(({ version }) => version), ['0.10.0', '0.9.1', '0.9.0']);
});

test('one version tells how much it brings, and one with nothing written has no button', () => {
  const { N, oweNews } = load();
  oweNews('0.9.1');
  assert.match(N.updated({ version: '0.10.0' })[2], /^news\.count_new 1 · news\.count_fixed 1$/);
  assert.doesNotMatch(load().N.updated({ version: '0.10.0' }).join(''), /data-do/);
});

test('what is not published yet stays out, and the texts cannot become HTML', () => {
  const { A, page, opened } = load(); A.opennews();
  const shown = page();
  assert.doesNotMatch(shown, /next/);
  assert.match(shown, /em &lt;Ajustes>/);
  assert.equal(shown.match(/news\.installed/g).length, 1);
  // Another year is said.
  assert.match(shown, /23 de dezembro de 2025/); assert.match(shown, /24 de dezembro</);
  A.foldnews('0.10.0'); A.foldnews('0.8.0');
  assert.deepEqual(unfolded(page()), ['0.8.0']);
  A.oldernews();
  assert.match(opened[0], /^https:\/\/github\.com\/.+\/releases$/);
});

test('numbers are compared as numbers, and a language without texts gets the English ones', () => {
  const { compareWithVersion, changesOf } = load({ language: 'fr' });
  assert.ok(compareWithVersion('0.10.0', '0.9.9') > 0 && compareWithVersion('1.0.0', '0.99.0') > 0 && compareWithVersion('0.9.0', '0.9.0') === 0);
  assert.match(changesOf(NEWS[1]), /new 0\.10\.0/);
  // It may come from the internet, in any shape.
  for (const odd of [{}, { en: null }, { en: { news: 'x', fixed: [1] } }, { en: { news: ['x', null] } }]) assert.equal(typeof changesOf(odd), 'string');
});

test('every version is written in every language, newest first', () => {
  const { VERSION_NEWS } = loadScripts(['version-news.js'], {}, ['VERSION_NEWS']), { LANGUAGES } = loadScripts(['i18n.js', 'pt.js', 'en.js'], { cfg: {}, navigator: { languages: [] } }, ['LANGUAGES']);
  const { compareWithVersion } = load(), published = VERSION_NEWS.filter(({ version }) => version !== 'next');
  assert.ok(VERSION_NEWS.length - published.length <= 1 && VERSION_NEWS.slice(1).every(({ version }) => version !== 'next'));
  published.slice(1).forEach((one, at) => assert.ok(compareWithVersion(published[at].version, one.version) > 0, one.version));
  for (const one of VERSION_NEWS) {
    if (one.version !== 'next') assert.match(one.date, /^\d{4}-\d\d-\d\d$/);
    for (const code of Object.keys(LANGUAGES)) {
      const { news, fixed } = one[code];
      assert.deepEqual([news.length, fixed.length], [one.en.news.length, one.en.fixed.length], `${one.version} ${code}`);
      assert.ok(news.length + fixed.length > 0 && news.every(change => change.length === 2 && change[0]) && fixed.every(Boolean), `${one.version} ${code}`);
    }
  }
  assert.ok(readSource('index.html').indexOf('version-news.js') < readSource('index.html').indexOf('news-page.js'));
});
