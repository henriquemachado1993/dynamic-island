/* How many times a second what moves for long is drawn: the logo of a working agent and the music's bars.
   Opening and closing always follow the screen: they are over in half a second. */

const MOTION_RATES = ['30', '60', '120', '144', '240'];
const TURN_SECONDS = 3, BARS_PER_SECOND = 20;
/* the bars get a new height 20 times a second; from 60 on, the way between two of them is drawn too */
const pathSteps = rate => Math.round(rate / BARS_PER_SECOND);
function motionPaces(choice) {
  if (choice === 'native') return { turn: 'linear', bars: 'linear', barTime: 1 / BARS_PER_SECOND };
  const rate = +choice || +MOTION_RATES[0], steps = pathSteps(rate);
  return { turn: `steps(${rate * TURN_SECONDS})`, bars: `steps(${steps})`, barTime: steps > 2 ? 1 / BARS_PER_SECOND : 0 };
}
function applyMotion() {
  const { turn, bars, barTime } = motionPaces(cfg.motion), { style } = document.documentElement;
  style.setProperty('--turn-pace', turn); style.setProperty('--bar-pace', bars); style.setProperty('--bar-time', barTime + 's');
}
const motionRow = () => line(tr('settings.motion'), seg('motion', [...MOTION_RATES.map(rate => [rate, rate]), ['native', tr('settings.motion_native')]])) + `<div class="hint">${tr('settings.motion_hint')}</div>`;
