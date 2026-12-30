/* The sky behind the weather tab: the ground of the whole island while that tab is on screen. Out of it there is no canvas
   to draw and no clock running. It moves at the rate the user picked (motion.js), and stands still for less motion. */

/* clouds and rain need no sharp edges, so it is drawn smaller than it shows */
const SKY_SHARPNESS = 0.75;
/* how slowly one sky becomes another, such as the one of another city, and how often the hour is looked at */
const SKY_CHANGES_MS = 900, SKY_LOOKS_MS = 1000, SKY_LEAVES_MS = 400;
const skyCanvas = document.createElement('canvas');
skyCanvas.className = 'sky'; skyCanvas.setAttribute('aria-hidden', 'true');
isl.prepend(skyCanvas);

let skyOn = false, skyFrame = 0, skyTimer = 0, skyLeaving = 0, skyDrawnAt = 0, skyLookedAt = 0, skyTime = 0, cloudsGone = 0;
/* the one drawn now and the one it is becoming */
let skyShown = null, skyWanted = null;

function wantSky(now) {
  const forecast = forecastInView();
  if (forecast) skyWanted = skyOf(forecast, now);
  skyShown ??= skyWanted; skyLookedAt = now;
}
/* the edges of the island, and the curves of the notch, are of its colour too */
function paintSkyEdges() {
  const edge = toHex(cfg.pos === 'bottom' ? skyShown.bottom : skyShown.top);
  if (isl.style.getPropertyValue('--bg') !== edge) isl.style.setProperty('--bg', edge);
}
function paintSky() {
  const width = view.offsetWidth, height = isl.style.height ? parseFloat(isl.style.height) : view.offsetHeight, [w, h] = [width, height].map(side => Math.round(side * SKY_SHARPNESS));
  if (!w || !h) return;
  if (skyCanvas.width !== w || skyCanvas.height !== h) { skyCanvas.width = w; skyCanvas.height = h }
  const ink = skyCanvas.getContext('2d');
  ink.setTransform(SKY_SHARPNESS, 0, 0, SKY_SHARPNESS, 0, 0);
  drawSky(ink, { width, height }, skyShown, skyTime, cloudsGone);
}
const LONGEST_SKY_STEP_MS = 100;
function moveSky(passed) {
  skyShown = skyBetween(skyShown, skyWanted, 1 - Math.exp(-passed / SKY_CHANGES_MS));
  skyTime += passed / 1000; cloudsGone += passed / 1000 * (1.5 + skyShown.wind * 0.14);
}
function turnSky(at) {
  skyFrame = 0;
  if (!skyOn || !isSeen()) return;
  const every = msBetweenPictures(), passed = at - skyDrawnAt;
  if (passed >= every - 1) {
    if (Date.now() - skyLookedAt >= SKY_LOOKS_MS) wantSky(Date.now());
    if (skyShown) { moveSky(Math.min(passed, LONGEST_SKY_STEP_MS)); paintSky(); paintSkyEdges() }
    // Counted from when it was due, or a rate the monitor cannot divide would come out lower.
    skyDrawnAt = passed < every * 2 ? skyDrawnAt + every : at;
  }
  const rest = skyDrawnAt + every - at - WAKES_BEFORE_MS;
  if (rest > 0) skyTimer = setTimeout(askSkyFrame, rest); else askSkyFrame();
}
function askSkyFrame() { clearTimeout(skyTimer); if (!skyFrame) skyFrame = requestAnimationFrame(turnSky) }
SIGHT_CHANGED.push(() => { if (skyOn && isSeen() && !lessMotion.matches) askSkyFrame() });
/* one picture, for who asked Windows for less motion */
function stillSky() { wantSky(Date.now()); if (skyShown) { skyShown = skyWanted; paintSky(); paintSkyEdges() } }

/* called by every draw, once the island has its size */
function lightSky(wanted) {
  const isOn = !!(wanted && forecastInView());
  if (isOn) { if (lessMotion.matches) stillSky(); else wantSky(Date.now()) }
  if (isOn === skyOn) return;
  skyOn = isOn; clearTimeout(skyLeaving); isl.classList.toggle('skied', isOn);
  if (isOn) { paintSkyEdges(); paintSky(); if (!lessMotion.matches) askSkyFrame(); return }
  cancelAnimationFrame(skyFrame); clearTimeout(skyTimer); skyFrame = 0;
  isl.style.removeProperty('--bg');
  // Gone from the screen, it keeps no memory either.
  skyLeaving = setTimeout(() => { skyCanvas.width = skyCanvas.height = 0; skyShown = skyWanted = null }, SKY_LEAVES_MS);
}
