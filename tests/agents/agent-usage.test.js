const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ limits = [], usage = null, hooksOn = true, limitsas = 'left' } = {}) {
  const known = {
    EXPERIMENTAL_AGENTS: ['grok', 'antigravity'], usage, cfg: { agents: ['codex', 'copilot'], limitsas }, line: () => '', seg: () => '', S: { hooksOn }, A: {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join() : ''), esc: String, label: String,
    brandLogo: String, BRAND_NAMES: {}, whenText: time => 'At ' + new Date(time).toISOString(), draw() {}, invoke: async () => limits
  };
  return loadScripts(['agent-usage.js'], known, ['readPlanLimits', 'limitsOf', 'limitsCard', 'agentsLimits', 'claudeRenewal', 'windowName', 'shareText', 'shareBar']);
}
const inDays = days => new Date(Date.now() + days * 86400000);

test('every limit shows what is left while it is still true', async () => {
  const { readPlanLimits, limitsOf } = load({ limits: [
    { agent: 'codex', minutes: 300, percent_left: 76, resets: inDays(0.1).getTime() / 1000 }, { agent: 'codex', minutes: 10080, percent_left: 41, resets: inDays(3).getTime() / 1000 },
    { agent: 'copilot', minutes: null, percent_left: 91.9, resets: inDays(3).toISOString() }] });
  await readPlanLimits();
  assert.deepEqual([...limitsOf('codex')].map(({ name, left }) => [name, left]), [['usage.hours 5', 76], ['usage.week', 41]]);
  assert.deepEqual([...limitsOf('copilot')].map(({ name, left }) => [name, left]), [['usage.month', 92]]);
});

test('a reading from before the plan renewed is not shown as a number', async () => {
  const { readPlanLimits, limitsOf, limitsCard } = load({ limits: [{ agent: 'copilot', percent_left: 3, resets: inDays(-1).toISOString() }] });
  await readPlanLimits();
  assert.equal(limitsOf('copilot')[0].left, null);
  assert.doesNotMatch(limitsCard('copilot'), /width:|usage\.left/);
  assert.match(limitsCard('codex'), /usage\.no_reading/);
});

test('Claude tells what is left too, and not what was used', () => {
  const { limitsOf } = load({ usage: { limits: [{ label: 'a', percent: 10, reset: '' }, { label: 'b', percent: 85, reset: '' }] } });
  assert.deepEqual([...limitsOf('claude')].map(({ left }) => left), [90, 15]);
});

test('who does not use Claude is not told that it is missing', () => {
  assert.doesNotMatch(load({ usage: { limits: [], error: 'no_cli' }, hooksOn: false }).agentsLimits(), /no_cli/);
  assert.match(load({ usage: { limits: [], error: 'no_cli' } }).agentsLimits(), /usage\.no_cli.*data-do="refresh"/);
});

test('the time Claude writes in English becomes a date', () => {
  const { claudeRenewal } = load(), now = new Date(2026, 11, 22, 14, 0);
  const read = text => { const time = claudeRenewal(text, now); return time && [time.getFullYear(), time.getMonth() + 1, time.getDate(), time.getHours(), time.getMinutes()].join(' ') };
  assert.equal(read('3:20pm (America/Sao_Paulo)'), '2026 12 22 15 20');
  assert.equal(read('9am (America/Sao_Paulo)'), '2026 12 23 9 0');
  assert.equal(read('12am'), '2026 12 23 0 0');
  assert.equal(read('Dec 26, 9am (America/Sao_Paulo)'), '2026 12 26 9 0');
  assert.equal(read('Jan 2 at 12:30pm'), '2027 1 2 12 30');
  assert.equal(read('in a while'), null);
});

test('a limit is told as used or as left, and the color always means what is left', () => {
  const [left, used] = ['left', 'used'].map(limitsas => load({ limitsas }));
  assert.deepEqual([left.shareText(18), used.shareText(18)], ['usage.left 18', 'usage.used 82']);
  assert.match(left.shareBar(18), /width:18%;background:var\(--warn,#ffb02e\)/);
  assert.match(used.shareBar(18), /width:82%;background:var\(--warn,#ffb02e\)/);
});

test('Grok and Antigravity are told as not read, and never as a limit reached', () => {
  const { limitsCard } = load({ limits: [] });
  for (const agent of ['grok', 'antigravity']) assert.match(limitsCard(agent), /usage\.not_told/);
});

test('while the agents are asked it says so, and a limit without a date is still a limit', async () => {
  const { readPlanLimits, limitsCard, limitsOf } = load({ limits: [{ agent: 'codex', minutes: 43200, percent_left: 28, resets: null }] });
  const asking = readPlanLimits();
  for (const agent of ['codex', 'grok']) assert.match(limitsCard(agent), /usage\.asking/);
  await asking;
  assert.deepEqual([limitsOf('codex')[0].left, limitsOf('codex')[0].note], [28, '']);
  assert.doesNotMatch(limitsCard('codex') + limitsCard('grok'), /usage\.asking/);
});
