const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const TABS = ['now', 'weather', 'msgs', 'claude', 'set'].map(tab => [tab, tab]);
function load(saved, { files = ['modules.js'], names = [], ...more } = {}) {
  const switched = [], localStorage = saved ? { cfg: 'saved' } : {};
  const known = {
    cfg: { hidden: [], tabs: [], forecast: true, chats: { on: true }, keys: { label: 'Alt + I' }, ...saved }, localStorage, TABS, NOTICES: ['vol', 'limit', 'ask', 'rain'],
    S: {}, A: { hub() {}, tab() {} }, P: {}, SUB: {}, V: { 'x-hub': () => 'the hub' }, tr: String, esc: String, I: String, bt: () => '', back: () => '', line: (_, control) => control, toggle: () => '', rowSaying: (title, hint, control) => control, switchFor: (act, isOn) => `[${act} ${!!isOn}]`,
    store() {}, draw() {}, switchAgents: () => switched.push('claude'), readChats: () => switched.push('msgs'), loadWeather: () => switched.push('weather'), weather: null, update: { possible: true }, updateSwitch: () => '[updates]', ...more
  };
  return { known, switched, ...known, ...loadScripts(files, known, ['orderedTabs', 'agentsOn', 'noticesInUse', ...names]) };
}
const shown = ({ orderedTabs }) => [...orderedTabs()].map(([tab]) => tab);

test('everyday use has no agents, nor their notices, and coding brings them back', () => {
  const island = load({});
  island.A.codertools();
  assert.deepEqual(shown(island), ['now', 'weather', 'msgs', 'set']);
  assert.deepEqual([...island.noticesInUse()], ['vol', 'rain']);
  assert.ok(!island.agentsOn());
  island.A.codertools();
  assert.deepEqual(shown(island), ['now', 'weather', 'msgs', 'claude', 'set']);
  assert.deepEqual(island.switched, ['claude', 'claude']);
});

test('hiding a tab switches off its part, and the settings can never be hidden', () => {
  const island = load({});
  ['weather', 'msgs', 'set', 'now'].forEach(tab => island.A.showtab(tab));
  assert.deepEqual(shown(island), ['now', 'claude', 'set']);
  assert.deepEqual(island.switched, ['weather', 'msgs']);
});

test('Rick and the coding tools are turned on apart from each other', () => {
  const island = load({ rick: { on: true } }), switches = () => island.SUB.tabs().match(/\[\w+ \w+\]/g);
  assert.deepEqual([...switches()], ['[rickon true]', '[codertools true]']);
  island.A.codertools();
  assert.deepEqual([...switches()], ['[rickon true]', '[codertools false]']);
});
