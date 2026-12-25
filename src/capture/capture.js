/* Choosing what to capture. The island becomes the bar of controls, over a dark layer (capture-cover.js) where the
   area is drawn, and a picture is taken from here. The video goes on in recording.js. */

Object.assign(P, {
  video: '<rect x="3" y="6.500" width="12.500" height="11" rx="2.500"/><path d="M15.500 11l5.500-3v8l-5.500-3"/>',
  pointer: '<path d="M6 3.500l12.500 8-5.500 1.300 3 5.700-2.600 1.300-2.900-5.700L6 18z"/>'
});
/* S.choosing is 'photo' or 'video' while the bar is on screen */
let isAimed = false, chosenTitle = '', countdown = 0;
const REACHES = ['part', 'window', 'screen'];

const choosingSeg = (act, options, chosen) => `<div class="seg">${options.map(([value, label]) => `<button data-do="${act}:${value}" aria-pressed="${value === chosen}">${label}</button>`).join('')}</div>`;
function captureSwitch(name, symbol) {
  const on = captureChoice(name), label = tr(on ? 'capture.is_on' : 'capture.is_off', { what: tr('capture.' + name) });
  return `<button class="b ${on ? 'lit' : 'dim'}" data-do="capflip:${name}" aria-label="${label}" data-tip="${label}" aria-pressed="${on}">${I(symbol)}</button>`;
}
const choosingBar = () => choosingSeg('capkind', [['photo', tr('capture.photo')], ['video', tr('capture.video')]], S.choosing)
  + choosingSeg('capreach', REACHES.map(reach => [reach, tr('capture.' + reach)]), captureChoice('reach')) + '<i class="split"></i>'
  + (S.choosing === 'video' ? captureSwitch('sound', 'vol') + captureSwitch('mic', captureChoice('mic') ? 'mic' : 'micx') : '') + captureSwitch('cursor', 'pointer')
  + `<button class="p a" data-do="capgo">${tr(S.choosing === 'video' ? 'capture.record' : 'now.capture')}</button>`;
V.choose = () => `<div class="choose-bar">${countdown ? `<span class="count-down num">${countdown}</span><span class="g">${tr('capture.starting')}</span>` : choosingBar()}${bt('capleave', 'x', tr('check.cancel'), 'n')}</div>`;

/* ---------- opening and leaving ---------- */
async function openChoosing(kind) {
  if (tape || S.choosing) return;
  S.choosing = kind; S.exp = null; isAimed = false; chosenTitle = '';
  draw();
  if (!await tryCapture('choose_area', { reach: captureChoice('reach') })) { S.choosing = null; draw() }
}
let counting = 0;
function forgetChoosing() { clearInterval(counting); countdown = 0; S.choosing = null; isAimed = false }
function leaveChoosing() {
  if (!S.choosing) return;
  forgetChoosing(); invoke('leave_choosing'); draw();
}
/* the answer in { made }, or nothing when it failed, which is told here */
async function tryCapture(command, given) {
  try { return { made: await T_.core.invoke(command, given) } }
  catch (reason) { console.error(command, reason); flash('failed', 5000, { text: tr('capture.failed') }); return null }
}
listen('capture_chosen', ({ area, title }) => { isAimed = !!area; chosenTitle = title });
listen('capture_key', key => { if (S.choosing) { if (key === 'go') goCapture(); else leaveChoosing() } });

/* ---------- capturing ---------- */
async function takePhoto() {
  const answer = await tryCapture('take_photo', { naming: captureNaming('capture.photo_name'), cursor: captureChoice('cursor'), copy: captureChoice('copy') });
  forgetChoosing();
  if (answer) tellCapture(answer.made); else draw();
}
/* the numbers go on the dark layer too, where the user is looking */
function countDown(then) {
  countdown = +captureChoice('wait');
  if (!countdown) return then();
  const tell = () => T_.event.emit('capture_count', countdown);
  tell(); draw();
  counting = setInterval(() => {
    countdown--; tell();
    if (countdown) return draw();
    clearInterval(counting); then();
  }, 1000);
}
function goCapture() {
  if (!S.choosing || countdown) return;
  if (!isAimed) return T_.event.emit('capture_nudge');
  if (S.choosing === 'photo') takePhoto(); else countDown(startRecording);
}
/* the whole screen, at once: also what is left to do over an app in full screen, where nothing can be shown */
async function captureThisScreen(kind) {
  if (tape || S.choosing) return;
  if (!await tryCapture('choose_this_screen')) return;
  if (kind === 'photo') takePhoto(); else { S.choosing = kind; chosenTitle = ''; startRecording('screen') }
}
const startCapture = kind => S.covered ? captureThisScreen(kind) : openChoosing(kind);

Object.assign(A, {
  capture(kind) { startCapture(kind) },
  capkind(kind) { S.choosing = kind },
  capreach(reach) { keepCaptureChoice('reach', reach); isAimed = false; invoke('choose_area', { reach }) },
  capgo() { goCapture() },
  capleave() { leaveChoosing() }
});
