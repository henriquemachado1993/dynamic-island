const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

function load(limits, usage = null) {
  const known = { usage, cfg: { agents: ['codex', 'copilot'] }, S: {}, A: {}, agentSessions: new Map(), tr: String, esc: String, brandLogo: String, BRAND_NAMES: {}, dateText: () => 'date', draw() {}, invoke: async () => limits };
  return loadScripts(['agent-usage.js'], known, ['readPlanLimits', 'planLeft', 'planRing']);
}
const inDays = days => new Date(Date.now() + days * 86400000);

test('a limit shows what is left while it is still true', async () => {
  const { readPlanLimits, planLeft } = load([{ agent: 'codex', percent_left: 47, resets: inDays(3).getTime() / 1000 }, { agent: 'copilot', percent_left: 91.9, resets: inDays(3).toISOString() }]);
  await readPlanLimits();
  assert.deepEqual([planLeft('codex').left, planLeft('copilot').left], [47, 92]);
});

test('a reading from before the plan renewed is not shown as a number', async () => {
  const { readPlanLimits, planLeft, planRing } = load([{ agent: 'copilot', percent_left: 3, resets: inDays(-1).toISOString() }]);
  await readPlanLimits();
  assert.equal(planLeft('copilot').left, null);
  assert.equal(planLeft('codex').left, null);
  assert.doesNotMatch(planRing('copilot'), /stroke-dasharray/);
});

test('Claude shows its tightest limit', () => {
  const { planLeft } = load([], { limits: [{ percent: 10 }, { percent: 85 }] });
  assert.equal(planLeft('claude').left, 15);
});
