const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load(cfg = {}, answer = true) {
  const heard = {}, asked = [], flashed = [];
  const known = {
    cfg: { power: true, poweraway: '10', ...cfg }, S: {}, A: { sub() {} }, N: {}, RANK: {}, tr: String, I: String, line: (name, control) => name + control, toggle: String, seg: String, bt: act => `[${act}]`, store() {}, draw() {}, next() {},
    listen: (event, hear) => { heard[event] = hear }, invoke: async (command, given) => { asked.push([command, { ...given }]); return answer }, flash: kind => flashed.push(kind)
  };
  return { ...known, heard, asked, flashed, ...loadScripts(['power-plan.js'], known, ['powerRows', 'suggestUltimate', 'unlockUltimate']) };
}
const plans = (...available) => ({ plan: 'balanced', available });

test('turning it on and off reaches Windows with the time chosen', () => {
  const { A, asked } = load({ power: false });
  A.powerswitch(); A.powerswitch();
  assert.deepEqual(asked, [['power_switching', { on: true, awayMinutes: 10 }], ['power_switching', { on: false, awayMinutes: 10 }]]);
});

test('playing uses the strongest plan there is, and a hidden one is offered', () => {
  const { heard, powerRows } = load();
  heard.power(plans('high', 'balanced', 'saver'));
  assert.match(powerRows(), /power\.while_playing<\/span><small>power\.high/);
  assert.match(powerRows(), /data-do="unlockultimate"/);
  heard.power(plans('ultimate', 'high', 'balanced', 'saver'));
  assert.match(powerRows(), /power\.while_playing<\/span><small>power\.ultimate/);
  assert.doesNotMatch(powerRows(), /unlockultimate/);
});

test('a computer with only the balanced plan promises nothing else', () => {
  const { heard, powerRows } = load();
  heard.power(plans('balanced'));
  assert.match(powerRows(), /power\.while_playing<\/span><small class="in-use">power\.balanced/);
  assert.doesNotMatch(powerRows(), /power\.while_away|power\.away_after/);
});

test('the suggestion comes once, and never to who has the plan or keeps this off', () => {
  const without = load(); without.heard.power(plans('high', 'balanced'));
  without.suggestUltimate(); without.suggestUltimate();
  assert.deepEqual(without.flashed, ['powertip']);
  const having = load(); having.heard.power(plans('ultimate')); having.suggestUltimate();
  const off = load({ power: false }); off.heard.power(plans('high')); off.suggestUltimate();
  assert.deepEqual([...having.flashed, ...off.flashed], []);
});

test('a refusal is said', async () => {
  const { heard, powerRows, unlockUltimate } = load({}, false);
  heard.power(plans('high', 'balanced'));
  await unlockUltimate();
  assert.match(powerRows(), /power\.unlock_failed/);
});

test('a plan is picked by hand, with the automatic one on or off', () => {
  for (const automatic of [true, false]) {
    const { A, heard, asked, powerRows } = load({ power: automatic });
    A.sub('games');
    heard.power(plans('high', 'balanced'));
    assert.match(powerRows(), /useplan:balanced" aria-pressed="true"/);
    assert.match(powerRows(), /useplan:high" aria-pressed="false"/);
    A.useplan('high');
    assert.deepEqual(asked, [['power_plans', {}], ['use_plan', { plan: 'high' }]]);
  }
});

test('the strongest plan is taken away only after asking, and is not suggested again', async () => {
  const { A, heard, asked, powerRows, suggestUltimate, flashed } = load();
  heard.power({ ...plans('ultimate', 'high', 'balanced'), removable: true });
  assert.doesNotMatch(powerRows(), /"removeplan"/);
  A.askremoveplan();
  assert.match(powerRows(), /data-do="removeplan"/);
  // Asked in its place, so it cannot be chosen meanwhile.
  assert.doesNotMatch(powerRows(), /useplan:ultimate/);
  assert.deepEqual(asked, []);
  A.keepplan();
  assert.doesNotMatch(powerRows(), /"removeplan"/);
  A.askremoveplan(); A.removeplan();
  assert.deepEqual(asked, [['remove_ultimate', {}]]);
  heard.power(plans('high', 'balanced')); suggestUltimate();
  assert.deepEqual(flashed, []);
});

test('the one that came with Windows cannot be taken away', () => {
  const { heard, powerRows } = load();
  heard.power({ ...plans('ultimate', 'balanced'), removable: false });
  assert.doesNotMatch(powerRows(), /askremoveplan/);
});

test('while it is being taken away, leaving the page and coming back does not ask again', () => {
  const { A, heard, asked, powerRows } = load();
  heard.power({ ...plans('ultimate', 'balanced'), removable: true });
  A.askremoveplan(); A.removeplan(); A.sub(''); A.sub('games');
  assert.doesNotMatch(powerRows(), /askremoveplan|"removeplan"/);
  A.removeplan();
  assert.equal(asked.filter(([command]) => command === 'remove_ultimate').length, 1);
});
