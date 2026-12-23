const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('./load-scripts.js');

const OPEN = { mods: 9, code: 73, label: 'Alt + Win + I' };
function load({ cfg = {}, taken = [] } = {}) {
  const heard = {}, asked = [], flashed = [], done = [];
  let press, clock = 10000;
  const S = { exp: 'hub', tab: 'set', sub: 'keys' }, sent = name => (...given) => done.push([name, ...given].join(':'));
  const known = {
    cfg: { keys: OPEN, ...cfg }, OPEN_KEYS: OPEN, bt: act => `[${act}]`, S, N: {}, SUB: {}, sys: null, view: { contains: () => true }, tr: (key, blanks) => key + (blanks?.action ? ` ${blanks.action}` : ''), esc: String, I: String, back: String, Date: { now: () => clock },
    A: { hub: sent('hub'), tab: sent('tab'), newnote: sent('newnote'), untuck: sent('untuck') }, tuck: sent('tuck'), isTucked: () => false, comeBack() {}, useKeys: sent('useKeys'), leaveNote() {}, typeIn: sent('typeIn'),
    store() {}, draw() {}, close: sent('close'), control: sent('control'), flash: kind => flashed.push(kind), micSymbol: () => 'mic', tabOn: () => true, NOTE_TOOLS: { bold: [null, 'b'], heading: [null, ''] },
    listen: (event, hear) => { heard[event] = hear }, document: { addEventListener: (_, act) => { press = act } },
    invoke: async (_, given) => { asked.push({ ...given }); return !taken.includes(given.code) }
  };
  const type = (code, mods = {}) => press({ code, key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code, keyCode: code.replace(/^Key/, '').charCodeAt(), preventDefault() { done.push('swallowed') }, stopImmediatePropagation() {}, ...mods });
  return { ...known, S, heard, asked, flashed, done, type, later: ms => { clock += ms }, ...loadScripts(['shortcuts.js', 'shortcuts-page.js'], known, ['registerAll', 'keysOf', 'shortcutWorks', 'SHORTCUT_NAMES', 'GESTURES', 'ISLAND_KEYS']) };
}

test('only the shortcut to open starts on, and what was already chosen is kept', async () => {
  const { registerAll, asked, SUB } = load();
  await registerAll();
  assert.deepEqual(asked, [{ id: 1, front: true, mods: 9, code: 73 }]);
  assert.equal(SUB.keys().match(/>keys\.off</g).length, 4);
});

test('each action gets its own keys, and can lose them', async () => {
  const { A, type, asked, keysOf, cfg } = load();
  A.record('mic'); await type('KeyM', { ctrlKey: true, altKey: true });
  assert.deepEqual(asked.at(-1), { id: 3, front: false, mods: 3, code: 77 });
  assert.equal(keysOf('mic').label, 'Ctrl + Alt + M');
  assert.equal(cfg.keys, OPEN);
  A.record('mic'); await type('Backspace');
  assert.deepEqual([keysOf('mic'), asked.at(-1).code], [null, 0]);
});

test('keys of another action are refused by its name, typed or caught by Windows', async () => {
  const { A, S, type, heard, asked, keysOf, SUB } = load({ cfg: { shortcuts: { note: { mods: 3, code: 78, label: 'Ctrl + Alt + N' } } } });
  A.record('timer'); await type('KeyN', { ctrlKey: true, altKey: true });
  assert.match(SUB.keys(), /keys\.own keys\.note/);
  A.record('timer'); heard.hotkey(1);
  assert.match(SUB.keys(), /keys\.own keys\.open/);
  assert.deepEqual([keysOf('timer'), asked.length, S.rec], [null, 0, false]);
});

test('keys another app has are said, and the ones before stay', async () => {
  const { A, type, asked, keysOf, shortcutWorks } = load({ taken: [75] });
  A.record('open'); await type('KeyK', { altKey: true });
  assert.equal(keysOf('open'), OPEN);
  assert.equal(asked.at(-1).code, 73);
  // The ones before were given back by Windows, so they still work.
  assert.equal(shortcutWorks('open'), true);
});

test('each one does its own thing', () => {
  const { heard, done, S } = load(), does = id => { done.length = 0; heard.hotkey(id); return done.join(' ') };
  assert.equal(does(2), 'tuck');
  S.tucked = true; assert.equal(does(2), 'untuck');
  assert.equal(does(3), 'control:mic_mute');
  assert.equal(does(4), 'hub tab:notes newnote useKeys');
  assert.equal(does(5), 'hub tab:focus useKeys typeIn:timer');
});

test('muting by shortcut is answered on the island, and muting elsewhere is not', () => {
  const { heard, flashed, later } = load(), state = mic_muted => heard.state({ mic_muted });
  state(false); state(true);
  assert.deepEqual(flashed, []);
  heard.hotkey(3); later(300); state(false);
  assert.deepEqual(flashed, ['micswitch']);
  state(true);
  assert.equal(flashed.length, 1);
});

test('everything in the page has its text', () => {
  const { SHORTCUT_NAMES, GESTURES, ISLAND_KEYS } = load(), texts = readSource('lang/en.js');
  const keys = [...SHORTCUT_NAMES.map(name => 'keys.' + name), ...Object.keys(GESTURES).map(when => 'gesture.' + when), ...Object.values(GESTURES).flat().flatMap(name => [`gesture.${name}`, `gesture.${name}_does`]), ...ISLAND_KEYS.flatMap(([does, key]) => [`keys.${does}_does`, ...(key.startsWith('keys.') ? [key] : [])])];
  for (const key of keys) assert.ok(texts.includes(`'${key}':`), key);
});

test('keys taken since the start do not work, and it is still said after giving up on others', async () => {
  const { registerAll, shortcutWorks, A, type, SUB } = load({ taken: [73] });
  await registerAll();
  assert.equal(shortcutWorks('open'), false);
  A.record('open'); await type('Escape');
  assert.equal(shortcutWorks('open'), false);
  assert.match(SUB.keys(), /keys\.taken/);
});

test('leaving the page stops waiting for keys, so typing elsewhere is not swallowed', () => {
  const { A, S, type, done } = load();
  A.record('mic'); S.sub = ''; type('KeyA');
  assert.ok(!S.rec && !done.includes('swallowed'));
  S.sub = 'keys'; A.record('mic'); type('KeyA');
  assert.ok(done.includes('swallowed'));
});

test('a shortcut is turned off by its button, and the one to open can go back to its default', async () => {
  const { A, asked, keysOf, SUB, cfg } = load({ cfg: { shortcuts: { mic: { mods: 3, code: 77, label: 'Ctrl + Alt + M' } } } });
  assert.match(SUB.keys(), /\[shortcutoff:mic\]/);
  assert.doesNotMatch(SUB.keys(), /shortcutreset|shortcutoff:note/);
  await A.shortcutoff('mic');
  assert.deepEqual([keysOf('mic'), asked.at(-1).id, asked.at(-1).code], [null, 3, 0]);
  await A.shortcutoff('open');
  assert.equal(cfg.keys, null);
  assert.match(SUB.keys(), /\[shortcutreset:open\]/);
  await A.shortcutreset('open');
  assert.deepEqual([cfg.keys.label, asked.at(-1).code], ['Alt + Win + I', 73]);
  assert.doesNotMatch(SUB.keys(), /shortcutreset/);
});
