const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

function load() {
  const heard = {}, asked = [], pointer = {}, cfg = { pos: 'top', side: 'center', mon: 'main' };
  const listenTo = (type, act) => { pointer[type] = act };
  const known = {
    cfg, A: {}, S: {}, tr: String, devicePixelRatio: 1, document: { addEventListener: listenTo }, apply() {}, draw() {}, areaChanges() {}, dock: { animate: steps => { known.glide = steps[0].translate } },
    isl: { addEventListener: listenTo, classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: cfg.side === 'left' ? 8 : 600, top: 8 }) },
    listen: (event, hear) => { heard[event] = hear }, invoke: async (command, given) => { asked.push([command, { ...given }]); return { x: 0, y: 0 } }
  };
  return { known, heard, asked, pointer, cfg, ...loadScripts(['place.js'], known, ['placeRow']) };
}

test('there are six places and only the current one is marked', () => {
  const { placeRow, known, cfg, asked } = load();
  assert.equal(placeRow().match(/data-do="spot:/g).length, 6);
  known.A.spot('bottom,right');
  assert.deepEqual([cfg.pos, cfg.side], ['bottom', 'right']);
  assert.match(placeRow(), /spot:bottom,right" aria-pressed="true"/);
  assert.equal(placeRow().match(/aria-pressed="true"/g).length, 1);
  assert.deepEqual(asked[0], ['place', { bottom: true, side: 'right', follow: false }]);
});

test('only the right button carries the closed island', () => {
  const { pointer, asked, known } = load(), drag = button => { pointer.pointerdown({ button, clientX: 0, clientY: 0 }); pointer.pointermove({ buttons: button === 2 ? 2 : 1, clientX: 30, clientY: 0 }) };
  drag(0);
  known.S.exp = 'hub'; drag(2);
  assert.deepEqual(asked, []);
  known.S.exp = null; drag(2);
  assert.equal(asked[0][0], 'carry');
});

test('let go, it glides from where it was to its new place', async () => {
  const { heard, known, cfg } = load();
  await heard.dropped({ bottom: false, side: 'left', x: -300, y: 40 });
  assert.equal(cfg.side, 'left');
  // It was at 300 on the screen and now is at 8.
  assert.equal(known.glide, '292px 40px');
});

test('on each side the island is against its edge, not in the middle of its window', () => {
  const rule = side => readSource('style.css').match(new RegExp(`#dock\\.${side}\\{([^}]*)\\}`))[1];
  // Never reversed: Rick is at the left of it and the second activity at its right, on any side.
  assert.match(rule('left'), /justify-content:flex-start/);
  assert.match(rule('right'), /justify-content:flex-end/);
  assert.doesNotMatch(rule('right'), /reverse/);
});
