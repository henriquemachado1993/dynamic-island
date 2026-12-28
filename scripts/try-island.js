/* Opens a built island apart from the user's own, to try it by script without touching anything of theirs: another home
   folder, no AI is ever called, and what would change the computer (volume, brightness, music, locking) does nothing.

   const { openIsland } = require('./scripts/try-island.js');
   const island = await openIsland({ exe, home });  // `home` keeps what was downloaded for the next time
   await island.js('sys.volume'); await island.picture('file.png'); island.close(); */

const { spawn } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const PORT = 9333, TRIES = 60, TRY_EVERY_MS = 400, STARTS_IN_MS = 2000, AROUND = 10;
const TOUCHES_THE_COMPUTER = ['volume.set', 'brightness.set', 'sound.mute', 'music.play', 'music.next', 'music.previous', 'microphone.switch', 'awake.switch', 'screen.lock', 'photo.take', 'radio.switch', 'github.open', 'sound.output', 'app.volume', 'drive.eject', 'speed.test', 'port.open', 'port.stop', 'model.free', 'power.plan'];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function findPage() {
  for (let i = 0; i < TRIES; i++) {
    await wait(TRY_EVERY_MS);
    try { const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(({ type, url }) => type === 'page' && /localhost\/?$/.test(url)); if (page) return page } catch { /* not open yet */ }
  }
  throw new Error('the island did not open');
}
/* a request to the AI is only written down in `toAI`, and answered with a text that says so */
const makeHarmless = `
  for (const name of ${JSON.stringify(TOUCHES_THE_COMPUTER)}) ISLAND_ACTIONS[name].run = () => () => {};
  window.toAI = []; wakeRick = () => {};
  window.reallyOpens = opensAtOnce; window.toOpen = []; opensAtOnce = async text => { const name = nameToOpen(text); if (name) toOpen.push(name); return false };
  askRick = async (text, isSpoken) => { toAI.push(text); rickTalk = { text, stage: 'done', by: 'claude', acts: [], ask: null, isSpoken, wasAsked: true, doneAt: Date.now(), told: { say: '[mock] this went to the AI', by: 'claude', refused: false, fail: null } }; S.exp = 'rick'; draw() };
  S.choosing = false; endWelcome(); cfg.rick.on = true; cfg.rick.voice.speaks = false; cfg.rick.minds = [{ id: 'claude', on: true, model: '' }]; store('cfg', cfg); draw()`;

async function openIsland({ exe, home }) {
  for (const folder of ['AppData/Local', 'AppData/Roaming', 'Downloads']) mkdirSync(join(home, folder), { recursive: true });
  const app = spawn(exe, [], { stdio: 'ignore', env: { ...process.env, USERPROFILE: home, LOCALAPPDATA: join(home, 'AppData/Local'), APPDATA: join(home, 'AppData/Roaming'), USERNAME: 'islandtest', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` } });
  const close = () => app.kill();
  try {
    const socket = new WebSocket((await findPage()).webSocketDebuggerUrl), answers = new Map(), errors = [];
    await new Promise(resolve => { socket.onopen = resolve });
    socket.onmessage = ({ data }) => {
      const { id, method, params, ...told } = JSON.parse(data);
      if (id) return answers.get(id)(told);
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(({ value, description }) => value ?? description).join(' '));
    };
    const send = (method, params = {}) => new Promise(resolve => { const id = answers.size + 1; answers.set(id, resolve); socket.send(JSON.stringify({ id, method, params })) });
    const js = async expression => {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
      return result.result.value;
    };
    const picture = async file => {
      const { x, width, height } = JSON.parse(await js('JSON.stringify(isl.getBoundingClientRect())'));
      const { result } = await send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, x - AROUND), y: 0, width: width + 2 * AROUND, height: height + 2 * AROUND, scale: 1 } });
      writeFileSync(file, Buffer.from(result.data, 'base64'));
    };
    await send('Runtime.enable'); await wait(STARTS_IN_MS); await js(makeHarmless);
    return { js, picture, send, errors, close };
  } catch (error) { close(); throw error }
}
module.exports = { openIsland, wait };
