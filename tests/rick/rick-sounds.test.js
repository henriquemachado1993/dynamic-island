const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load({ sounds = 'alive', ears = null } = {}) {
  const played = [], later = [], closed = [];
  const known = {
    cfg: { rick: { sounds } }, A: {}, RICK_PARTS: { rickspeak: { draw: () => 'voices ' } }, rickEars: ears, closeEars: () => closed.push(1), draw() {}, console: { error() {} },
    saveRick: change => Object.assign(known.cfg.rick, change), setTimeout: act => later.push(act), tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), I: name => `<i ${name}>`, bt: (act, icon) => `<button ${act} ${icon}>`,
    invoke: async (command, given) => { played.push(command === 'rick_cue' ? `${given.set} ${given.what}` : command) }
  };
  const loaded = loadScripts(['speech-samples.js', 'rick-sounds.js'], known, ['playCue', 'CUE_SETS', 'CUE_MOMENTS']);
  return { ...known, ...loaded, known, played, closed, page: () => known.RICK_PARTS.rickspeak.draw(), async goOn() { later.splice(0).forEach(act => act()); await tick() } };
}

test('the chosen set is the one heard, and none is silence', () => {
  const rick = load(); rick.playCue('on'); rick.A.cueuse('wood'); rick.playCue('done'); rick.A.cueuse('none'); rick.playCue('off'); rick.A.cueuse('made up');
  assert.deepEqual(rick.played, ['alive on', 'wood done']);
  assert.equal(rick.known.cfg.rick.sounds, 'none');
});

test('a set is heard whole before it is chosen, never by the microphone, and stops with another click', async () => {
  const rick = load({ ears: {} });
  rick.A.cuehear('star'); await tick();
  assert.match(rick.page(), /cuehear:star pause/);
  for (let i = 0; i < 6; i++) await rick.goOn();
  assert.deepEqual(rick.played, [...rick.CUE_MOMENTS].map(what => 'star ' + what));
  assert.deepEqual([rick.closed.length, rick.known.cfg.rick.sounds], [1, 'alive']);
  assert.match(rick.page(), /cuehear:star play/);
  rick.played.length = 0;
  rick.A.cuehear('drop'); await tick(); rick.A.cuehear('drop'); rick.A.cuehear('drop'); await tick(); await rick.goOn();
  assert.deepEqual(rick.played.filter(name => name.startsWith('drop')), ['drop on', 'drop on', 'drop done'], 'the stopped one does not go on beside the new one');
});

test('every set has its sounds, its place in Rust and its name in each language', () => {
  const { CUE_SETS, CUE_MOMENTS } = load(), voice = join(__dirname, '../../src-tauri/src/rick/voice'), read = file => readFileSync(file, 'utf8');
  assert.deepEqual(readdirSync(join(voice, 'cues')).sort(), [...CUE_SETS].flatMap(set => [...CUE_MOMENTS].map(what => `${set}-${what}.wav`)).sort());
  for (const set of CUE_SETS) assert.ok(read(join(voice, 'cue.rs')).includes(`set!("${set}"`), set);
  for (const language of ['pt', 'en']) for (const set of CUE_SETS) assert.ok(['', '_hint'].every(part => read(join(__dirname, `../../src/lang/${language}.js`)).includes(`'cue.${set}${part}'`)), `${language} ${set}`);
});
