const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const GOOD = { notifications_denied: false, installer: true, claude: true, github: true, codex: true, copilot: false };
async function check(found, { hidden = [], usage = { limits: [] }, S = {}, github = {}, agents = [], rick = { on: false }, minds = [], signedOut = [] } = {}) {
  const inUse = minds.map(({ id }) => ({ id })), known = {
    mindsFound: minds, mindsInUse: () => inUse, mindUsable: id => minds.find(mind => mind.id === id).is_here, mindsReady: () => inUse.filter(({ id }) => known.mindUsable(id)), mindName: String, isSignedOut: id => signedOut.includes(id), SIGNS_IN_WITH: { claude: 'claude', codex: 'codex' }, nextStep: id => ({ text: 'install ' + id }), findMinds() {},
    cfg: { rick, hidden, agents, tabs: [], forecast: true, chats: { on: true }, github: true, keys: { label: 'Alt + I' } }, shortcutWorks: () => true, S: { hooksOn: true, ...S }, A: {}, listen() {}, P: {}, SUB: {}, TABS: [], NOTICES: [], BRAND_NAMES: { codex: 'Codex', copilot: 'Copilot', grok: 'Grok', antigravity: 'Antigravity' }, EXPERIMENTAL_AGENTS: ['grok', 'antigravity'],
    tr: String, esc: String, I: String, bt: () => '', back: () => '', line: String, store() {}, draw() {}, auto: true, usage, weather: {}, weatherError: false, weatherBlocked: () => false, askUsage() {}, askGithub() {}, github: { error: null, ...github },
    invoke: async command => command === 'checkup' ? { ...GOOD, ...found } : true
  };
  const island = loadScripts(['modules.js', 'checkup.js', 'helper-steps.js', 'rick-check.js'], known, ['checks', 'lookAround', 'SUB', 'checkSummary']);
  await island.lookAround();
  return { rows: island.checks(), html: island.SUB.check(), summary: island.checkSummary() };
}
const claudeIn = ({ rows }) => rows.find(({ name }) => name === 'Claude Code');

test('with everything there, nothing is missing', async () => {
  const { rows } = await check({});
  assert.ok(rows.every(({ state }) => state === 'ok' || state === 'optional'));
});

test('who does not code is never told about coding tools', async () => {
  const { html } = await check({ claude: false }, { hidden: ['claude', 'github'] });
  assert.doesNotMatch(html, /Claude|Codex|Copilot|GitHub/);
});

test('installing is only offered after its terms are shown', async () => {
  const before = await check({ claude: false });
  assert.match(before.html, /data-do="confirm:install-claude"/);
  assert.doesNotMatch(before.html, /data-do="install:/);
  const asked = await check({ claude: false }, { S: { confirming: 'install-claude' } });
  assert.match(asked.html, /check\.install_terms[\s\S]*data-do="install:claude"/);
});

test('without an installer, or after it failed, there is the official page', async () => {
  assert.equal(claudeIn(await check({ claude: false, installer: false })).fix.act, 'helperpage:claude');
  assert.equal(claudeIn(await check({ claude: false }, { S: { installsFailed: ['claude'] } })).fix.act, 'helperpage:claude');
});

test('signed out and blocked notifications each have their way out', async () => {
  assert.equal(claudeIn(await check({}, { usage: { error: 'login', limits: [] } })).fix.act, 'signin:claude');
  assert.match((await check({ notifications_denied: true })).html, /missing[\s\S]*data-do="msgprivacy"/);
});

test('GitHub is asked for only by who turned it on', async () => {
  const row = ({ rows }) => rows.find(({ name }) => name === 'GitHub');
  assert.equal(row(await check({ github: false })).fix.act, 'confirm:install-github');
  assert.equal(row(await check({}, { github: { error: 'login' } })).fix.act, 'signin:github');
  assert.equal(row(await check({})).state, 'ok');
});

test('what needs solving comes first, without scrolling to find it', async () => {
  const { rows } = await check({ claude: false });
  assert.equal(rows[0].name, 'Claude Code');
});

test('an experimental agent is only looked for by who follows it', async () => {
  const names = ({ rows }) => [...rows.map(({ name }) => name)];
  assert.ok(!names(await check({})).includes('Grok'));
  const found = names(await check({ grok: true }, { agents: ['grok'] }));
  assert.ok(found.includes('Grok') && !found.includes('Antigravity'));
});

test('who follows Grok can install it and then sign in', async () => {
  const row = async found => (await check(found, { agents: ['grok'] })).rows.find(({ name }) => name === 'Grok');
  assert.equal((await row({ grok: false })).fix.act, 'confirm:install-grok');
  assert.equal((await row({ grok: true, grok_ready: false })).fix.act, 'signin:grok');
  assert.equal((await row({ grok: true, grok_ready: true })).state, 'ok');
});

test('no agent is required over the others: each is missing only for who follows it', async () => {
  const onlyCodex = await check({ claude: false }, { S: { hooksOn: false }, agents: ['codex'] });
  assert.deepEqual([claudeIn(onlyCodex).state, claudeIn(onlyCodex).fix.act, onlyCodex.summary], ['optional', 'confirm:install-claude', 'check.all_good']);
  const codexIn = ({ rows }) => rows.find(({ name }) => name === 'Codex'), gone = { claude: true, codex: false };
  assert.deepEqual([codexIn(await check(gone)).state, codexIn(await check(gone)).fix.act], ['optional', 'confirm:install-codex']);
  assert.equal(codexIn(await check(gone, { agents: ['codex'] })).state, 'missing');
});

test('Claude Code signed out matters only to who connected it', async () => {
  const state = async hooksOn => claudeIn(await check({}, { usage: { error: 'login', limits: [] }, S: { hooksOn } })).state;
  assert.deepEqual([await state(false), await state(true)], ['optional', 'missing']);
});

test('Rick is there when he is on, and says what he lacks', async () => {
  const row = async more => (await check({ grok_ready: false }, { rick: { on: true }, ...more })).rows.find(({ name }) => name === 'Rick'), here = id => ({ id, is_here: true });
  assert.equal((await check({})).rows.some(({ name }) => name === 'Rick'), false);
  assert.deepEqual([(await row()).state, (await row()).fix.act], ['missing', 'sub:rickai']);
  assert.equal((await row({ rick: { on: true, hunch: 'gemma' } })).state, 'optional');
  assert.equal((await row({ minds: [{ id: 'codex', is_here: false }] })).text, 'install codex');
  const out = { minds: [here('claude')], signedOut: ['claude'] };
  assert.deepEqual([(await row(out)).state, (await row(out)).fix.act], ['missing', 'signin:claude']);
  assert.equal((await row({ minds: [here('claude')], usage: { error: 'login', limits: [] } })).fix.act, 'signin:claude');
  const spare = await row({ minds: [here('claude'), here('codex')], signedOut: ['claude'] });
  assert.deepEqual([spare.state, spare.text], ['ok', 'codex']);
});

test('what another package brings along is said before installing', async () => {
  const terms = async helper => (await check({ claude: false, codex: false }, { S: { confirming: 'install-' + helper } })).html;
  assert.match(await terms('codex'), /check\.brings/);
  assert.match((await check({ copilot: false }, { S: { confirming: 'install-copilot' } })).html, /check\.brings/);
  assert.doesNotMatch(await terms('claude'), /check\.brings/);
});
