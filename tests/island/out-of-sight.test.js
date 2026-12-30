const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

function load() {
  const known = {}, classes = new Set(), told = [];
  const { isSeen, SIGHT_CHANGED } = loadScripts(['out-of-sight.js'], {
    listen: (event, act) => { known[event] = act }, document: { documentElement: { classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } } },
    isl: 'island', bub: 'bubble', keepPace: root => told.push(root), areaChanges: () => told.push('area')
  }, ['isSeen', 'SIGHT_CHANGED']);
  SIGHT_CHANGED.push(() => told.push(isSeen()));
  return { ...known, isSeen, told, isStopped: () => classes.has('unseen') };
}

test('with nobody to see it the animations stop, and go on only when nothing hides it any more', () => {
  const sight = load();
  sight.covered(true); assert.deepEqual([sight.isSeen(), sight.isStopped()], [false, true]);
  sight.away(true); sight.covered(false); assert.equal(sight.isStopped(), true);
  sight.away(false); assert.deepEqual([sight.isSeen(), sight.isStopped()], [true, false]);
  assert.deepEqual(sight.told, ['area', false, 'area', false, 'area', false, 'island', 'bubble', 'area', true]);
});

test('every animation is stopped, those made in front and behind an element too', () => {
  assert.match(readSource('style.css'), /\.unseen \*,\.unseen ::before,\.unseen ::after\{animation:none!important\}/);
});

test('the sound is not measured for bars that nobody sees', () => {
  let isHidden = false; const asked = [];
  const island = { classList: { contains: () => false }, querySelector: () => ({}), getBoundingClientRect: () => ({}) };
  const { tellWhatIsShown } = loadScripts(['island-area.js'], { isSeen: () => !isHidden, isl: island, bub: island, S: {}, control() {}, invoke: async (command, given) => { asked.push(given.bars) } }, ['tellWhatIsShown']);
  tellWhatIsShown(); isHidden = true; tellWhatIsShown();
  assert.deepEqual(asked, [true, false]);
});
