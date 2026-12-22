/* Which app is using the camera or the microphone, with that app's own icon. */

const APP_BRANDS = { discord: 'discord', teams: 'teams', slack: 'slack', whatsapp: 'whatsapp', telegram: 'telegram', signal: 'signal', chrome: 'chrome', edge: 'edge', firefox: 'firefox', brave: 'brave', opera: 'opera', spotify: 'spotify', claude: 'claude' };
const appIcons = {};
async function loadAppIcon(file) {
  appIcons[file] = '';
  const icon = await invoke('thumb', { path: file });
  if (icon) { appIcons[file] = icon; draw() }
}
/* the brand's logo, the icon Windows shows for the app, or the symbol of what it is using */
function appIcon({ name, file }, symbol) {
  const brand = APP_BRANDS[name.toLowerCase()];
  if (brand) return brandLogo(brand);
  if (!(file in appIcons)) loadAppIcon(file);
  return appIcons[file] ? `<img class="brand square" src="${esc(appIcons[file])}" alt="" draggable="false">` : I(symbol);
}
const inUse = (app, symbol) => `<span class="sourced">${appIcon(app, symbol)}<span class="dot light${symbol === 'cam' ? ' cam' : ''}"></span></span>`;
const micSymbol = () => sys?.mic_muted ? 'micx' : 'mic';
const micButton = () => bt('cmd:mic_mute', micSymbol(), tr(sys?.mic_muted ? 'mic.unmute' : 'common.mute'), sys?.mic_muted ? 'on' : '');

V['c-cam'] = () => C(`${inUse(sys.cam_app, 'cam')}${esc(sys.cam_app.name)}<span class="sp"></span>${I('cam')}`);
V['c-mic'] = () => C(`${inUse(sys.mic_app, 'mic')}${esc(sys.mic_app.name)}<span class="sp"></span>${I(micSymbol())}`);
V['x-cam'] = () => {
  const app = sys?.cam_app;
  if (!app) return note(I('cam'), tr('camera.name'), tr('camera.off'), hub(), 400);
  const doing = !sys.mic_app ? 'camera.using' : sys.mic_muted ? 'camera.using_mic_muted' : 'camera.using_mic';
  return note(appIcon(app, 'cam'), esc(app.name), tr(doing), `${sys.mic_app ? micButton() : ''}${hub()}`, 400);
};
V['x-mic'] = () => {
  const app = sys?.mic_app;
  return note(app ? appIcon(app, 'mic') : I('mic'), app ? esc(app.name) : tr('mic.name'), tr(sys?.mic_muted ? 'mic.muted' : 'mic.using'), `${micButton()}${hub()}`, 360);
};
summary.cam = () => [inUse(sys.cam_app, 'cam'), esc(sys.cam_app.name), I('cam')];
summary.mic = () => [inUse(sys.mic_app, 'mic'), esc(sys.mic_app.name), I(micSymbol())];
