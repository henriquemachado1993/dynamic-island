const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

const NAMES = ['now', 'weather', 'msgs', 'claude', 'set'];
/* rows 50 tall, one under the other, in a list tall enough not to scroll */
function load({ hidden = [], active = null } = {}) {
  const heard = {}, listen = (event, act) => { (heard[event] ??= []).push(act) }, classes = () => { const set = new Set(); return { add: (...names) => names.forEach(name => set.add(name)), remove: (...names) => names.forEach(name => set.delete(name)), contains: name => set.has(name) } };
  const cfg = { tabs: [], hidden }, stored = [], timers = [];
  const allTabs = () => [...NAMES].sort((a, b) => cfg.tabs.indexOf(a) - cfg.tabs.indexOf(b)).map(tab => [tab, tab]);
  const list = { classList: classes(), querySelectorAll: () => rows }, pane = { scrollTop: 0, getBoundingClientRect: () => ({ top: -1000, bottom: 1000 }) };
  const rows = NAMES.map((name, i) => {
    const row = { dataset: { tabItem: name }, classList: classes(), style: {}, parentElement: list, offsetWidth: 400, getBoundingClientRect: () => ({ top: i * 50, left: 0, width: 400 }), setPointerCapture() {} };
    row.classList.add('row');
    row.closest = query => query === '.pane' ? pane : query === '[data-tab-item]' ? row : null;
    return row;
  });
  const known = { P: {}, cfg, store: () => stored.push([...cfg.tabs]), allTabs, orderedTabs: () => allTabs().filter(([tab]) => !hidden.includes(tab)), isl: { addEventListener: listen }, document: { addEventListener: listen, get activeElement() { return active && rows[NAMES.indexOf(active)] } }, draw() {}, swallow: false, requestAnimationFrame() {}, setTimeout: act => timers.push(act) };
  const island = loadScripts(['tab-order.js'], known, ['orderTabs']);
  const send = (event, given) => heard[event].forEach(act => act(given));
  const drag = (name, distance, end = 'pointerup') => {
    const target = rows[NAMES.indexOf(name)], y = NAMES.indexOf(name) * 50 + 20;
    send('pointerdown', { button: 0, target, clientX: 5, clientY: y });
    send('pointermove', { buttons: 1, pointerId: 1, clientX: 5, clientY: y + distance });
    send(end, {}); timers.splice(0).forEach(act => act());
  };
  return { cfg, stored, rows, drag, send, ...island };
}

test('a tab dragged down goes where it is let go, and the others close the gap', () => {
  const { cfg, drag } = load();
  drag('weather', 98);
  assert.deepEqual([...cfg.tabs], ['now', 'msgs', 'claude', 'weather', 'set']);
});

test('it goes no further than the ends', () => {
  const { cfg, drag } = load();
  drag('claude', -900);
  assert.deepEqual([...cfg.tabs], ['claude', 'now', 'weather', 'msgs', 'set']);
});

test('a click, a cancelled drag and one back in its place change nothing', () => {
  for (const [distance, end] of [[3], [98, 'pointercancel'], [12]]) {
    const { stored, drag, rows } = load();
    drag('weather', distance, end);
    assert.deepEqual(stored, []);
    assert.ok(rows.every(({ style }) => !style.translate));
  }
});

test('moving the tabs in the bar leaves the hidden ones where they were', () => {
  const { cfg, orderTabs } = load({ hidden: ['weather'] });
  orderTabs(['msgs', 'now', 'claude', 'set']);
  assert.deepEqual([...cfg.tabs], ['msgs', 'weather', 'now', 'claude', 'set']);
});

test('Alt and the arrows move the one in focus', () => {
  const { cfg, stored, send } = load({ active: 'msgs' }), press = (key, altKey = true) => send('keydown', { key, altKey, preventDefault() {} });
  press('ArrowUp', false); press('ArrowLeft');
  assert.deepEqual(stored, []);
  press('ArrowUp');
  assert.deepEqual([...cfg.tabs], ['now', 'msgs', 'weather', 'claude', 'set']);
});

test('the bar of icons has its middle where the island has, whatever its width', () => {
  assert.match(readSource('style.css'), /\.tabs\{width:432px;margin-inline:calc\(50% - 216px\)!important\}/);
});
