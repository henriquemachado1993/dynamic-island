const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load(iconFromWindows) {
  const asked = [];
  const known = {
    V: {}, summary: {}, sys: {}, esc: String, draw() {}, tr: String, bt: () => '', hub: () => '', C: String, note: (icon, title) => `${icon}|${title}`,
    I: symbol => `symbol:${symbol}`, brandLogo: brand => `logo:${brand}`, invoke: async (_, { path }) => { asked.push(path); return iconFromWindows }
  };
  return { asked, known, ...loadScripts(['privacy.js'], known, ['appIcon', 'V', 'summary']) };
}
const settled = () => new Promise(resolve => setImmediate(resolve));

test('a known app using the microphone shows its logo', () => {
  const { known, V, summary } = load();
  known.sys.mic_app = { name: 'Discord', file: 'C:\\Discord.exe' };
  assert.equal(V['x-mic'](), 'logo:discord|Discord');
  assert.match(summary.mic()[0], /logo:discord/);
  assert.match(V['c-mic'](), /logo:discord/);
});

test('any other app shows the icon Windows has for it, asked for once', async () => {
  const { asked, appIcon } = load('data:image/png;base64,AA');
  const recorder = { name: 'Recorder', file: 'C:\\Recorder.exe' };
  assert.equal(appIcon(recorder, 'mic'), 'symbol:mic');
  await settled();
  assert.match(appIcon(recorder, 'mic'), /src="data:image\/png;base64,AA"/);
  assert.deepEqual(asked, ['C:\\Recorder.exe']);
});

test('without an icon the symbol stays', async () => {
  const { appIcon } = load(null);
  appIcon({ name: 'Ghost', file: 'x' }, 'cam');
  await settled();
  assert.equal(appIcon({ name: 'Ghost', file: 'x' }, 'cam'), 'symbol:cam');
});
