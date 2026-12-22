const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

const TABS = ['now', 'weather', 'msgs', 'claude', 'set'].map(tab => [tab, tab]);
function load(saved, { files = ['modules.js'], names = [], ...more } = {}) {
  const switched = [], localStorage = saved ? { cfg: 'saved' } : {};
  const known = {
    cfg: { hidden: [], tabs: [], forecast: true, chats: { on: true }, keys: { label: 'Alt + I' }, ...saved }, localStorage, TABS, NOTICES: ['vol', 'limit', 'ask', 'rain'],
    S: {}, A: { hub() {}, tab() {} }, P: {}, SUB: {}, V: { 'x-hub': () => 'the hub' }, tr: String, esc: String, I: String, bt: () => '', back: () => '', line: (_, control) => control,
    store() {}, draw() {}, switchAgents: () => switched.push('claude'), readChats: () => switched.push('msgs'), loadWeather: () => switched.push('weather'), weather: null, ...more
  };
  return { known, switched, ...known, ...loadScripts(files, known, ['orderedTabs', 'agentsOn', 'noticesInUse', ...names]) };
}
const shown = ({ orderedTabs }) => [...orderedTabs()].map(([tab]) => tab);

test('everyday use has no agents, nor their notices, and coding brings them back', () => {
  const island = load({});
  island.A.use('general');
  assert.deepEqual(shown(island), ['now', 'weather', 'msgs', 'set']);
  assert.deepEqual([...island.noticesInUse()], ['vol', 'rain']);
  assert.ok(!island.agentsOn());
  island.A.use('coder');
  assert.deepEqual(shown(island), ['now', 'weather', 'msgs', 'claude', 'set']);
  assert.deepEqual(island.switched, ['claude', 'claude']);
});

test('hiding a tab switches off its part, and the settings can never be hidden', () => {
  const island = load({});
  ['weather', 'msgs', 'set', 'now'].forEach(tab => island.A.showtab(tab));
  assert.deepEqual(shown(island), ['now', 'claude', 'set']);
  assert.deepEqual(island.switched, ['weather', 'msgs']);
});

test('moving a tab counts the hidden ones too', () => {
  const island = load({ hidden: ['weather'] });
  island.A.move('msgs,-1');
  assert.deepEqual([...island.cfg.tabs], ['now', 'msgs', 'weather', 'claude', 'set']);
});

const withWelcome = { files: ['modules.js', 'welcome.js'], names: ['askFirstUse'] };
test('the question is only for who never opened the island, and comes back until answered', () => {
  assert.equal(load({}, withWelcome).V['x-hub'](), 'the hub');
  const fresh = load(null, withWelcome);
  assert.ok(!fresh.agentsOn());
  assert.match(fresh.V['x-hub'](), /start:general[\s\S]*start:coder/);
  fresh.A.checkup = () => {};
  fresh.A.start('coder');
  assert.equal(fresh.V['x-hub'](), 'the hub');
  assert.ok(fresh.agentsOn());
});
