const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load(rules) {
  const sent = [], known = { RICK_PARTS: { rickask: { draw: () => 'modes ', opens() {} } }, A: {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), folderText: path => path.replace('Downloads', 'Baixados'), esc: text => text.replace(/</g, '&lt;'), bt: act => `[${act}]`, inCard: String, draw() {},
    invoke: async (command, given) => { if (given) { sent.push(given.rule); rules = rules.filter(rule => rule !== given.rule) } return rules } };
  return { ...known, ...loadScripts(['rick-always.js'], known, ['alwaysText']), sent };
}

test('what is always allowed is listed with its place, and can be asked again', async () => {
  const rules = [{ action: 'file.move', place: 'Downloads > Documents/<a>' }, { action: 'radio.switch', place: 'wifi' }], { RICK_PARTS: { rickask }, A, sent } = load(rules);
  assert.equal(rickask.draw(), 'modes ');
  rickask.opens(); await tick();
  assert.match(rickask.draw(), /always\.file\.move Baixados Documents\/&lt;a>.*always\.radio\.switch Wi-Fi/);
  await A.alwaysdrop('0');
  assert.deepEqual(sent, [rules[0]]);
  assert.doesNotMatch(rickask.draw(), /file\.move/);
});
