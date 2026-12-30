const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ on = true, less = false, ears = null } = {}) {
  const looks = new Set(['off']), woken = [], shapes = [], seat = { dataset: {}, label: '', setAttribute: (name, text) => { seat.label = text }, classList: { contains: look => looks.has(look), toggle: (look, isOn) => { if (isOn) looks.add(look); else looks.delete(look) } } };
  const known = {
    $: () => seat, SHAPES: shapes, S: { exp: null, note: null }, cfg: { rick: { on } }, isTucked: () => !!known.S.tucked, areaChanges: () => shapes.push('told'), rickEars: ears, lessMotion: { matches: less }, tr: key => key,
    pictureInUse: () => known.S.free ? 'free' : 'auto', ballCanvas: { drawnAs: 'auto' }, wakeOrb: () => woken.push(1), isAtWork: () => !!known.S.agentWorks
  };
  const loaded = loadScripts(['rick-seat.js'], known, ['seatRick', 'isBallHome']);
  return { ...known, ...loaded, seat, looks, woken, shapes, isEmpty() { loaded.seatRick(); return looks.has('off') } };
}

test('he is beside the closed island whatever it shows, notices too, and takes clicks there', () => {
  const { S, seat, shapes, isEmpty } = load();
  assert.equal(isEmpty(), false);
  S.note = { k: 'vol' };
  assert.equal(isEmpty(), false);
  assert.equal(shapes[0], seat);
  assert.deepEqual([seat.dataset.tip, seat.label], ['rick.voice_open', 'rick.voice_open']);
});

test('with the island open, tucked, waiting for a file or choosing what to capture he is not there', () => {
  for (const state of [{ exp: 'hub' }, { exp: 'rick' }, { tucked: true }, { drop: true }, { choosing: 'photo' }]) {
    const { S, isEmpty } = load(); isEmpty();
    Object.assign(S, state);
    assert.equal(isEmpty(), true, JSON.stringify(state));
  }
});

test('turned off, he leaves no place empty', () => {
  assert.equal(load({ on: false }).isEmpty(), true);
});

test('Windows is told where to click only when he comes or goes', () => {
  const { seatRick, shapes } = load();
  seatRick(); seatRick(); seatRick();
  assert.equal(shapes.filter(what => what === 'told').length, 1);
});

test('without motion a ring tells that the microphone is open', () => {
  const ring = given => { const { seatRick, looks } = load(given); seatRick(); return looks.has('is-open') };
  assert.deepEqual([ring({ less: true, ears: {} }), ring({ less: true }), ring({ ears: {} })], [true, false, false]);
});

test('when he goes back to asking, the ball changes colour with nothing else on the island changing', () => {
  const { S, seatRick, woken } = load();
  seatRick();
  assert.equal(woken.length, 0);
  S.free = true; seatRick();
  assert.equal(woken.length, 1);
});
