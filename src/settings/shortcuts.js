/* The shortcuts that work from any app: what each one does, and choosing its keys. Only the first starts turned on,
   so no combination is taken from other programs without being asked for. */

/* `front`: it opens the island to be used by keyboard, so Windows has to bring it forward. The place in the list is the
   number Windows knows the shortcut by. */
const SHORTCUTS = {
  open: { front: true, run: openByKeyboard },
  tuck: { run() { if (S.tucked || isTucked()) A.untuck(); else { S.exp = null; tuck() } } },
  mic: { run() { micAskedAt = Date.now(); control('mic_mute') } },
  note: { front: true, run() { leaveNote(); A.hub(); A.tab('notes'); A.newnote(); useKeys() } },
  timer: { front: true, run() { A.hub(); A.tab('focus'); useKeys(); typeIn('timer') } },
  shot: { run() { if (S.choosing) leaveChoosing(); else startCapture('photo') } },
  screen: { run() { captureThisScreen('photo') } },
  video: { run() { if (tape) endRecording(); else if (S.choosing) leaveChoosing(); else startCapture('video') } },
  pause: { run() { pauseRecording() } },
  talk: { run() { talkByKeys() } }
};
const SHORTCUT_NAMES = Object.keys(SHORTCUTS);
/* free in a Windows as it comes, and offered with a button */
const SUGGESTED_KEYS = { shot: { mods: 9, code: 67, label: 'Alt + Win + C' }, screen: { mods: 9, code: 80, label: 'Alt + Win + P' }, video: { mods: 9, code: 86, label: 'Alt + Win + V' }, talk: { mods: 9, code: 65, label: 'Alt + Win + A' } };
/* the first one is older than the others, and keeps its place in the settings already saved */
const keysOf = name => name === 'open' ? cfg.keys : cfg.shortcuts?.[name] ?? null;
function keepKeys(name, keys) {
  if (name === 'open') cfg.keys = keys; else cfg.shortcuts = { ...cfg.shortcuts, [name]: keys };
  store('cfg', cfg);
}
/* { action: [text, keys, other action] } */
const shortcutFails = {};
/* the ones Windows did not give, because another app has them */
const unheard = new Set();
const shortcutWorks = name => !!keysOf(name) && !unheard.has(name);
const failText = name => { const [text, keys, other] = shortcutFails[name] ?? ['keys.taken', keysOf(name).label]; return tr(text, { keys, action: other ? tr('keys.' + other) : '' }) };

async function register(name, keys) {
  const given = await invoke('shortcut', { id: SHORTCUT_NAMES.indexOf(name) + 1, front: !!SHORTCUTS[name].front, mods: keys?.mods ?? 0, code: keys?.code ?? 0 });
  if (given) unheard.delete(name); else unheard.add(name);
  return !!given;
}
async function registerAll() {
  for (const name of SHORTCUT_NAMES.filter(keysOf)) await register(name, keysOf(name));
}

/* only while its page is on screen, or keys typed somewhere else would be lost */
function isRecording() {
  if (S.exp !== 'hub' || S.tab !== 'set' || !['keys', 'rickvoice'].includes(S.sub)) S.rec = false;
  return !!S.rec;
}

function openByKeyboard() {
  comeBack();
  if (S.exp && S.keys) return close();
  if (!S.exp) A.hub();
  useKeys(); draw();
  if (!view.contains(document.activeElement)) focusStart();
}
listen('hotkey', id => {
  const name = SHORTCUT_NAMES[id - 1];
  // Windows keeps the keys of the island's own shortcuts from the page, so this is how it learns they were pressed.
  if (isRecording()) { refuse(S.rec, name); return draw() }
  if (S.drop) return;
  SHORTCUTS[name].run(); draw();
});

/* the microphone may be off the screen, so the shortcut says how it was left */
let micAskedAt = 0, micWasMuted = null;
const MIC_ANSWERS_WITHIN = 3000;
listen('state', ({ mic_muted: muted }) => {
  if (micWasMuted !== null && muted !== micWasMuted && Date.now() - micAskedAt < MIC_ANSWERS_WITHIN) { micAskedAt = 0; flash('micswitch', 1800) }
  micWasMuted = muted;
});
N.micswitch = () => [I(micSymbol()), tr('mic.name'), tr(sys?.mic_muted ? 'mic.muted' : 'mic.on')];

/* ---------- choosing the combination ---------- */
const keyName = e => /^Key/.test(e.code) ? e.code.slice(3) : /^Digit/.test(e.code) ? e.code.slice(5) : { Space: tr('keys.space'), ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[e.code] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
const keysLabel = (mods, e) => [[2, 'Ctrl'], [1, 'Alt'], [4, 'Shift'], [8, 'Win']].filter(([bit]) => mods & bit).map(([, name]) => name).concat(keyName(e)).join(' + ');
/* pressing its own keys again changes nothing */
function refuse(name, owner) {
  S.rec = false;
  if (owner !== name) shortcutFails[name] = ['keys.own', keysOf(owner).label, owner];
}
async function choose(name, wanted) {
  const owner = SHORTCUT_NAMES.find(other => other !== name && keysOf(other)?.mods === wanted.mods && keysOf(other).code === wanted.code);
  if (owner) return refuse(name, owner);
  if (await register(name, wanted)) return keepKeys(name, wanted);
  shortcutFails[name] = ['keys.refused', wanted.label];
  await register(name, keysOf(name));
}
function turnOff(name) {
  S.rec = false; delete shortcutFails[name];
  keepKeys(name, null);
  return register(name, null);
}
/* the page only hears this key when it is let go */
const PRINT_SCREEN = 'PrintScreen';
/* the others come turned off, so only this one has something to go back to */
const isChanged = name => name === 'open' && (cfg.keys?.mods !== OPEN_KEYS.mods || cfg.keys.code !== OPEN_KEYS.code);
async function hearKeys(e) {
  if (!isRecording()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
  const mods = (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0) | (e.metaKey ? 8 : 0), name = S.rec;
  if (!mods && e.key !== PRINT_SCREEN && e.key !== 'Escape' && e.key !== 'Backspace') return;
  S.rec = false; delete shortcutFails[name];
  if (mods || e.key === PRINT_SCREEN) await choose(name, { mods, code: e.keyCode, label: keysLabel(mods, e) });
  else if (e.key === 'Backspace') turnOff(name);
  draw();
}
document.addEventListener('keydown', hearKeys, true);
document.addEventListener('keyup', e => e.key === PRINT_SCREEN && hearKeys(e), true);
A.shortcutoff = turnOff;
A.shortcutuse = async name => { S.rec = false; delete shortcutFails[name]; await choose(name, SUGGESTED_KEYS[name]); draw() };
A.shortcutreset = async name => { S.rec = false; delete shortcutFails[name]; await choose(name, OPEN_KEYS); draw() };
A.record = name => { S.rec = S.rec === name ? false : name; if (S.rec) { delete shortcutFails[name]; useKeys() } };
