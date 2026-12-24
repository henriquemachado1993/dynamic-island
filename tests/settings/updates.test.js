const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');
const { downloadAddress, releaseManifest } = require('../../scripts/release-manifest.js');

const DAY = 86400000;
function setUp({ newer = null, on = true, installed = true, quiet = false, kept = {}, fails = false, news } = {}) {
  const asked = [], flashed = [], heard = {}, clock = { now: 1e12 }, state = { newer, quiet, fails };
  const core = { invoke: async command => { asked.push(command); if (state.fails) throw new Error('offline'); return command === 'look_for_update' ? state.newer && { version: state.newer, news } : null } };
  const known = {
    P: {}, N: {}, A: {}, S: {}, RANK: {}, cfg: { updates: on }, T_: { core }, Date: class extends Date { static now() { return clock.now } },
    load: (key, other) => kept[key] ?? other, store: (key, value) => { kept[key] = value }, allowed: () => !state.quiet, invoke: async () => installed, listen: (event, hear) => { heard[event] = hear },
    flash: (kind, _, given) => flashed.push(kind + ' ' + given.version), draw() {}, next() {}, setTimeout() {}, setInterval() {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks) : ''), I: String, esc: String,
    toggle: (label, value, act) => `[${act} ${value}]`, hintLine: String, appVersion: '0.9.0', owed: [], oweNews: before => known.owed.push(before), changesOf: ({ version }) => `(${version})`, newsBetween: (all, after, upTo) => all.filter(({ version }) => version > after && version <= upTo)
  };
  return { ...known, asked, flashed, heard, clock, state, kept, ...loadScripts(['updates.js'], known, ['watchUpdates', 'startUpdates', 'updateRows', 'updateAlert', 'tellUpdated', 'installUpdate']) };
}

test('nothing is asked while it is off, or in a copy that was not installed', async () => {
  for (const given of [{ on: false }, { installed: false }]) {
    const { startUpdates, watchUpdates, asked } = setUp({ newer: '1.0.0', ...given });
    await startUpdates(); await watchUpdates();
    assert.deepEqual(asked, []);
  }
});

test('it asks once a day and tells each version once', async () => {
  const { startUpdates, watchUpdates, asked, flashed, clock, state } = setUp({ newer: '1.0.0' });
  await startUpdates();
  for (const wait of [0, DAY / 2, DAY / 2]) { clock.now += wait; await watchUpdates() }
  assert.equal(asked.length, 2);
  assert.deepEqual(flashed, ['update 1.0.0']);
  state.newer = '1.1.0'; clock.now += DAY; await watchUpdates();
  assert.deepEqual(flashed, ['update 1.0.0', 'update 1.1.0']);
});

test('held back by quiet hours, it is told later without asking again', async () => {
  const { startUpdates, watchUpdates, asked, flashed, state } = setUp({ newer: '1.0.0', quiet: true });
  await startUpdates(); await watchUpdates();
  assert.deepEqual(flashed, []);
  state.quiet = false; await watchUpdates();
  assert.deepEqual([asked.length, flashed.length], [1, 1]);
});

test('without internet it says so when asked to look, and tries again in the next hour', async () => {
  const { startUpdates, watchUpdates, asked, flashed, updateRows, updateAlert } = setUp({ fails: true });
  await startUpdates(); await watchUpdates(); await watchUpdates();
  assert.equal(asked.length, 2);
  assert.deepEqual(flashed, []);
  assert.match(updateRows(), /update\.failed[\s\S]*data-do="lookupdate"/);
  assert.equal(updateAlert(), '');
});

test('a found version can be installed, shows its download and can be tried again', async () => {
  const { startUpdates, watchUpdates, installUpdate, updateAlert, heard, state } = setUp({ newer: '1.0.0' });
  await startUpdates(); await watchUpdates();
  assert.match(updateAlert(), /update\.found 1\.0\.0[\s\S]*data-do="getupdate"/);
  state.fails = true;
  const installing = installUpdate();
  heard.update_progress(40);
  assert.match(updateAlert(), /update\.getting 40/);
  assert.doesNotMatch(updateAlert(), /data-do/);
  await installing;
  assert.match(updateAlert(), /update\.not_installed[\s\S]*data-do="getupdate"/);
});

test('the new version is told the first time it opens, but not on a first install', () => {
  const { tellUpdated, flashed, owed } = setUp();
  tellUpdated('1.0.0'); tellUpdated('1.0.0'); tellUpdated('1.1.0');
  assert.deepEqual([flashed, owed], [['updated 1.1.0'], ['1.0.0']]);
});

test('what changes can be read before installing, from every version since this one', async () => {
  const { A, startUpdates, watchUpdates, updateAlert, installUpdate } = setUp({ newer: '1.1.0', news: [{ version: '1.1.0' }, { version: '1.0.0' }, { version: '0.9.0' }, null, 'odd'] });
  await startUpdates(); await watchUpdates();
  assert.match(updateAlert(), /data-do="peeknews" aria-expanded="false"[\s\S]*data-do="getupdate"/);
  assert.doesNotMatch(updateAlert(), /\(1\.1\.0\)/);
  A.peeknews();
  assert.match(updateAlert(), /\(1\.1\.0\)[\s\S]*\(1\.0\.0\)/);
  assert.doesNotMatch(updateAlert(), /\(0\.9\.0\)/);
  const installing = installUpdate();
  assert.doesNotMatch(updateAlert(), /data-do/);
  await installing;
});

test('the release points to the file as GitHub names it', () => {
  assert.equal(downloadAddress('1.2.3'), 'https://github.com/henriquemachado1993/dynamic-island/releases/download/v1.2.3/Dynamic.Island_1.2.3_x64-setup.exe');
  const { version, platforms, news } = releaseManifest({ version: '1.2.3', signature: 'abc\n', news: [{ version: '1.2.3' }] });
  assert.deepEqual([version, platforms['windows-x86_64'].signature], ['1.2.3', 'abc']);
  assert.deepEqual(news, [{ version: '1.2.3' }]);
});
