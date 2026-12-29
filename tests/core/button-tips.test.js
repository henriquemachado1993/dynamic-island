const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sourceScripts, readSource, loadScripts } = require('../load-scripts.js');

function load({ opensUp = false } = {}) {
  const heard = {}, clock = { now: 1e6 }, timers = [], looks = new Set();
  const piece = () => ({ style: {}, dataset: {}, kids: [], setAttribute() {}, append(kid) { this.kids.push(kid) }, getBoundingClientRect: () => ({ width: 60, height: 28 }), classList: { add: look => looks.add(look), remove: look => looks.delete(look), toggle: (look, isOn) => isOn ? looks.add(look) : looks.delete(look) } });
  const tip = piece(), island = { offsetWidth: 400, getBoundingClientRect: () => ({ left: 100, right: 500, width: 400 }) };
  let made = 0;
  const known = {
    innerHeight: 800, Date: class extends Date { static now() { return clock.now } }, getComputedStyle: () => ({ textOverflow: 'ellipsis' }),
    setTimeout: act => timers.push(act), clearTimeout: () => { timers.length = 0 }, setInterval() {}, clearInterval() {},
    document: { createElement: () => made++ ? piece() : tip, body: { append() {} }, documentElement: { addEventListener() {} }, querySelector: q => q === '#isl' ? island : opensUp ? {} : null, addEventListener: (name, hear) => { heard[name] = hear } }
  };
  const button = (text, left = 200) => { const one = { dataset: { tip: text }, isConnected: true, closest: q => q === '[data-tip]' ? one : null, getBoundingClientRect: () => ({ left, top: 20, bottom: 56, width: 36 }) }; return one };
  return { ...loadScripts(['button-tips.js'], known, ['hideTip', 'tipPlace', 'splitKeys']), tip, clock, button, isShown: () => looks.has('on'), over: (target, clientX = 1) => heard.pointerover({ target, clientX, clientY: 1 }), press: (target, clientX = 1) => heard.pointerdown({ target, clientX, clientY: 1 }), wait: () => timers.splice(0).forEach(act => act()) };
}

test('the first tip waits, and the next one comes at once', () => {
  const { over, wait, isShown, tip, button } = load();
  over(button('System'));
  assert.ok(!isShown());
  wait();
  assert.deepEqual([isShown(), tip.textContent], [true, 'System']);
  over(button('Settings'));
  assert.equal(tip.textContent, 'Settings');
  over(null);
  assert.ok(!isShown());
});

test('what needs explaining says it below its name, and how long it lasts', () => {
  const { over, wait, tip, button } = load(), lock = button('Unrestricted');
  Object.assign(lock.dataset, { tipAbout: 'Does it all', tipLeft: '42 min' });
  over(lock); wait();
  assert.deepEqual(tip.kids.map(({ className, textContent }) => [className, textContent]), [['about', 'Does it all'], ['left', '42 min']]);
});

test('a redraw while it waits does not make it wait again', () => {
  const { over, wait, isShown, button } = load(), first = button('System');
  over(first); first.isConnected = false;
  over(button('System')); wait();
  assert.ok(isShown());
});

test('a click sends it away, and it does not come back over the same button', () => {
  const { over, wait, press, isShown, button, clock } = load(), system = button('System');
  over(system); wait(); press(system);
  assert.ok(!isShown());
  over(null); over(button('System')); wait();
  assert.ok(!isShown(), 'the redraw put other elements there');
  over(button('System'), 3); wait();
  assert.ok(!isShown(), 'moving inside the same button');
  clock.now += 5000; over(null, 90); over(system); wait();
  assert.ok(isShown());
});

test('it stays between the sides of the island, and goes over the button on the bottom edge', () => {
  const size = { width: 100, height: 28 }, room = { left: 100, right: 500 }, at = left => ({ left, top: 20, bottom: 56, width: 36 });
  const { tipPlace } = load();
  assert.deepEqual([tipPlace(at(200), room, size, 800).x, tipPlace(at(105), room, size, 800).x, tipPlace(at(460), room, size, 800).x], [168, 108, 392]);
  assert.equal(tipPlace(at(200), room, size, 800).y, 60);
  assert.equal(load({ opensUp: true }).tipPlace(at(200), room, size, 800).y, -12);
});

test('the keys are told apart from the name, and only a text cut short shows itself', () => {
  const { splitKeys, over, wait, isShown, tip } = load();
  assert.deepEqual([...splitKeys('Bold (Ctrl+B)')], ['Bold', 'Ctrl + B']);
  assert.deepEqual([...splitKeys('Notes (3)')], ['Notes (3)', '']);
  const text = scrollWidth => ({ dataset: {}, isConnected: true, textContent: 'A long name', scrollWidth, clientWidth: 100, closest: () => null, getBoundingClientRect: () => ({ left: 200, top: 20, bottom: 56, width: 100 }) });
  over(text(100)); wait();
  assert.ok(!isShown());
  over(text(180)); wait();
  assert.equal(tip.textContent, 'A long name');
});

test('no page uses the tip of the browser', () => {
  assert.deepEqual(sourceScripts.filter(file => /\btitle="|(?:button|seat|element)\.title = /.test(readSource(file))), []);
});
