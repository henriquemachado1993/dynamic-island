/* How many times a second what moves for long is drawn: what shows that an agent works, the ball of Rick, and the music's bars.
   Opening and closing always follow the screen: they are over in half a second. */

const MOTION_RATES = ['30', '60', '120', '144', '240'];
const TURN_SECONDS = 3, BARS_PER_SECOND = 20;
/* the bars get a new height 20 times a second; from 60 on, the way between two of them is drawn too */
const pathSteps = rate => Math.round(rate / BARS_PER_SECOND);
function motionPaces(choice) {
  if (choice === 'native') return { turn: 'linear', short: 'linear', bars: 'linear', barTime: 1 / BARS_PER_SECOND };
  const rate = +choice || +MOTION_RATES[0], steps = pathSteps(rate);
  return { turn: `steps(${rate * TURN_SECONDS})`, short: `steps(${Math.round(rate / 10)})`, bars: `steps(${steps})`, barTime: steps > 2 ? 1 / BARS_PER_SECOND : 0 };
}
/* for what is drawn by script: 0 is every picture of the monitor */
const msBetweenPictures = () => cfg.motion === 'native' ? 0 : 1000 / (+cfg.motion || +MOTION_RATES[0]);
function applyMotion() {
  const { turn, short, bars, barTime } = motionPaces(cfg.motion), { style } = document.documentElement;
  style.setProperty('--turn-pace', turn); style.setProperty('--short-pace', short); style.setProperty('--bar-pace', bars); style.setProperty('--bar-time', barTime + 's');
}
/* A redraw makes these again. Counted from when the page opened, they go on from the same place instead of starting over. */
function keepPace(root) {
  for (const move of root.getAnimations({ subtree: true })) if (move.effect.getTiming().iterations === Infinity) move.startTime = 0;
}
const motionRow = () => line(tr('settings.motion'), seg('motion', [...MOTION_RATES.map(rate => [rate, rate]), ['native', tr('settings.motion_native')]])) + `<div class="hint">${tr('settings.motion_hint')}</div>`;
