/* What Rick's ball does while he waits: a movement that goes on, and now and then a gesture over it. His colours stay still,
   because turning without end is what says that the microphone is open. The drawing is not touched: the ball that is
   already drawn is moved, and drawn again only when the colours or the eyes change. */

/* how much each one breathes and floats */
const REST_MOVES = { breathe: [1, 0], float: [0, 1], both: [1, 1], none: [0, 0] };
const BREATH_MS = 4600, FLOAT_MS = 4000, SWAY_MS = 6500;
const BREATH_GROWS = 0.055, FLOAT_GOES = 0.045, SWAY_TILTS = 3;
const GESTURE_WAITS_MS = 5000, GESTURE_WAITS_WITHIN_MS = 6000, PREVIEW_WAITS_MS = 1000, PREVIEW_WAITS_WITHIN_MS = 600;
/* one that should have come long ago, while he was out of sight, is not made as soon as he is back */
const GESTURE_MISSED_MS = 1000;
/* how far the colours go in a turn */
const SPIN_TURNS = 7;

const easedBetween = (from, to, part) => { const at = Math.min(1, Math.max(0, (part - from) / (to - from))); return at * at * (3 - 2 * at) };
/* goes up between the first two, and down between the last two */
const upAndDown = (rises, full, falls, over, part) => easedBetween(rises, full, part) * (1 - easedBetween(falls, over, part));
const arch = (from, to, part) => part > from && part < to ? Math.sin((part - from) / (to - from) * Math.PI) : 0;
/* `lasts` in milliseconds, and `pose` by how much of it went by, from 0 to 1. Places are parts of the ball's canvas. */
const BALL_GESTURES = {
  dip: { lasts: 1100, pose(part) { const falls = arch(0, 0.62, part), lands = upAndDown(0.56, 0.62, 0.62, 0.74, part); return { away: falls * 0.15 + arch(0.62, 0.86, part) * 0.045, wide: 1 - falls * 0.05 + lands * 0.13, tall: 1 + falls * 0.07 - lands * 0.15 } } },
  stretch: { lasts: 1700, pose(part) { const flat = upAndDown(0, 0.25, 0.3, 0.5, part), high = upAndDown(0.35, 0.6, 0.68, 0.95, part); return { wide: 1 + flat * 0.17 - high * 0.13, tall: 1 - flat * 0.15 + high * 0.2, blink: upAndDown(0.05, 0.2, 0.7, 0.85, part) } } },
  peek: { lasts: 2400, pose(part) { const side = upAndDown(0.42, 0.58, 0.8, 0.98, part) - upAndDown(0, 0.14, 0.36, 0.5, part); return { across: side * 0.075, tilt: side * 9, look: side } } },
  spin: { lasts: 1700, turns: SPIN_TURNS, pose(part) { const size = 1 + upAndDown(0, 0.4, 0.5, 1, part) * 0.1; return { wide: size, tall: size } } },
  shiver: { lasts: 800, pose(part) { const shakes = (1 - part) * Math.sin(part * Math.PI * 11); return { across: shakes * 0.045, tilt: shakes * 7, blink: upAndDown(0.1, 0.25, 0.5, 0.7, part) } } }
};

const newRest = (waits, within) => ({ waits, within, clock: 0, breath: 0, drift: 0, gesture: '', last: '', went: 0, held: 1, nextAt: 0, turned: 0 });
/* the ball in use, and the one that shows the gestures in the settings */
const ballRest = newRest(GESTURE_WAITS_MS, GESTURE_WAITS_WITHIN_MS), gesturesShown = newRest(PREVIEW_WAITS_MS, PREVIEW_WAITS_WITHIN_MS);
/* the ones that show a movement each */
const movesShown = Object.fromEntries(Object.keys(REST_MOVES).map(move => [move, newRest(0, 0)]));

const restInUse = () => Object.hasOwn(REST_MOVES, cfg.rick.rests) ? cfg.rick.rests : 'breathe';
const NO_REST = { move: 'none', gestures: false };
/* nobody sees him behind something over the whole screen, or with the computer locked */
const outOfSight = { covered: false, away: false };
const isSeen = () => !outOfSight.covered && !outOfSight.away;
for (const why of Object.keys(outOfSight)) listen(why, is => { outOfSight[why] = !!is; wakeOrb() });
const restOf = mood => mood === 'still' && !lessMotion.matches && isSeen() ? { move: restInUse(), gestures: cfg.rick.gestures !== false } : NO_REST;

const waitForGesture = (rest, now) => { rest.nextAt = now + rest.waits + Math.random() * rest.within };
const settleGesture = (rest, now) => { rest.last = rest.gesture; rest.gesture = ''; waitForGesture(rest, now) };
/* before it is asked what moves: whether a gesture begins, and when the next one does */
function beginGesture(rest, wants, now) {
  if (rest.gesture) return;
  if (!wants.gestures || !rest.nextAt || now > rest.nextAt + GESTURE_MISSED_MS) return void waitForGesture(rest, now);
  if (now < rest.nextAt) return;
  const others = Object.keys(BALL_GESTURES).filter(name => name !== rest.last);
  Object.assign(rest, { gesture: others[Math.floor(Math.random() * others.length)], went: 0, held: 1 });
}
const isRestMoving = (rest, { move }) => !!rest.gesture || rest.breath > 0.001 || rest.drift > 0.001 || move !== 'none';
function moveRest(rest, { move, gestures }, passed, now) {
  const [breathes, floats] = REST_MOVES[move];
  rest.clock += passed;
  rest.breath = nearing(rest.breath, breathes, passed, 350); rest.drift = nearing(rest.drift, floats, passed, 350);
  if (!rest.gesture) return;
  // Called in the middle of one, he lets go of it at once, without a jump.
  if (!gestures) { rest.held = nearing(rest.held, 0, passed, 60); if (rest.held < 0.02) settleGesture(rest, now); return }
  const { lasts, turns = 0 } = BALL_GESTURES[rest.gesture], before = rest.went;
  rest.went = Math.min(1, before + passed / lasts); rest.turned += turns * (easedBetween(0, 1, rest.went) - easedBetween(0, 1, before));
  if (rest.went === 1) settleGesture(rest, now);
}
/* `away` is from the edge of the screen where the island is, and `look` to which side the eyes go */
function poseOf(rest) {
  const { across = 0, away = 0, wide = 1, tall = 1, tilt = 0, look = 0, blink = 0 } = rest.gesture ? BALL_GESTURES[rest.gesture].pose(rest.went) : {}, wave = length => Math.sin(rest.clock / length * 2 * Math.PI);
  const breath = 1 + BREATH_GROWS * rest.breath * wave(BREATH_MS), { held } = rest;
  return { across: across * held, away: away * held + FLOAT_GOES * rest.drift * wave(FLOAT_MS), wide: (1 + (wide - 1) * held) * breath, tall: (1 + (tall - 1) * held) * breath, tilt: tilt * held + SWAY_TILTS * rest.drift * wave(SWAY_MS), look: look * held, blink: blink * held };
}
/* Breathing is so slow that at 180 pictures a second the edge goes 0.007 of a point in each: all of them would look the
   same, and cost as much as when he talks, the whole day. This is how long until the next one that could be told apart. */
const SEEN_FROM_POINTS = 0.05, LONGEST_REST_STEP_MS = 40, BALL_REACH = 0.29;
function msToSeeRest({ clock, breath, drift }, points) {
  const speed = (goes, length) => goes * points * 2 * Math.PI / length * Math.abs(Math.cos(clock / length * 2 * Math.PI));
  const goes = speed(BREATH_GROWS * BALL_REACH * breath, BREATH_MS) + speed(FLOAT_GOES * drift, FLOAT_MS) + speed(SWAY_TILTS * Math.PI / 180 * BALL_REACH * drift, SWAY_MS);
  return Math.min(LONGEST_REST_STEP_MS, SEEN_FROM_POINTS / goes);
}
function poseBall(canvas, { across, away, wide, tall, tilt }) {
  const down = cfg.pos === 'bottom' ? -away : away, isStraight = Math.abs(across) + Math.abs(away) + Math.abs(tilt) + Math.abs(wide - 1) + Math.abs(tall - 1) < 0.001;
  const moved = isStraight ? '' : `translate(${(across * 100).toFixed(2)}%,${(down * 100).toFixed(2)}%) rotate(${tilt.toFixed(3)}deg) scale(${wide.toFixed(4)},${tall.toFixed(4)})`;
  if ((canvas.posed ?? '') !== moved) canvas.style.transform = canvas.posed = moved;
}
/* in a gesture the eyes go along with it, over where the mouse has them */
function eyesPosed(eyes, { look, blink }) {
  if (!cfg.rick.eyes) return eyes;
  const { gaze: [across, up] = [0, 0] } = eyes, free = 1 - Math.abs(look);
  return { gaze: [across * free + look, up * free], blink: Math.max(eyes.blink, blink) };
}
