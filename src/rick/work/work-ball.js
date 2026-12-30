/* Rick beside an agent that works, or a song that plays: which moment it is, and dressing his ball for it. Only on his seat,
   with nobody talking to him and with the island in view. The ball itself is drawn by rick-orb.js, that asks here. */

/* often enough for hands that type, and no more than the user chose for what moves (motion.js) */
const WORK_STEP_MS = 40;
const LETS_GO_MS = 90, BEAT_FOLLOWS_MS = 55, HEARD_LATELY_MS = 400;
/* from the ball to the island, which in the notch is farther (rick.css) */
const ISLAND_FAR = 26.5, NOTCH_FAR = 41;
/* one of the moments, for who asked Windows for less motion */
const STILL_AT_WORK = 2.3;

const workInUse = () => Object.hasOwn(WORK_SCENES, cfg.rick.works) ? cfg.rick.works : 'monitor';
const reactsToAgents = () => cfg.rick.reacts !== false;
/* `time` in seconds goes on only while it is drawn; `held` is how much of it shows, from 0 to 1 */
const working = { moment: '', before: '', agent: '', time: 0, since: 0, held: 0 };
const cheering = { agent: '', until: 0 };
const hearing = { held: 0, beat: 0, bass: 0, heardAt: 0 };

const isFreeToWork = () => ball.classList.contains('home') && isSeen() && orbMood() === 'still';
AGENT_ENDED.push(({ agent }) => { if (reactsToAgents() && !lessMotion.matches) Object.assign(cheering, { agent, until: performance.now() + CHEERS_FOR * 1000 }); wakeOrb() });
listen('levels', ([bass]) => { hearing.bass = bass / 100; hearing.heardAt = performance.now() });

/* what goes on with the agents, whether or not he shows it */
function momentNow() {
  const session = frontAgent();
  if (session?.asks.length) return { agent: session.agent, moment: reactsToAgents() ? 'ask' : 'wait' };
  if (cheering.until > performance.now()) return { agent: cheering.agent, moment: 'done' };
  return session ? { agent: session.agent, moment: 'work' } : { moment: '' };
}
/* nothing to hold and nothing to say is the same as no work */
function momentShown() {
  if (!isFreeToWork()) return { moment: '' };
  const now = momentNow();
  return workInUse() === 'none' && ['work', 'wait'].includes(now.moment) ? { moment: '' } : now;
}
const hearsMusic = () => cfg.rick.phones !== false && !!sys?.media?.playing && !isVideo(sys.media) && isFreeToWork();
const isAtWork = () => working.held > 0 || hearing.held > 0 || !!momentShown().moment || hearsMusic();

/* what the colours turned in the party stays turned, or they would jump back */
function leaveMoment() { if (working.moment === 'done') ballRest.turned += SPIN_TURNS * easedBetween(...PARTY_TURNS, working.time - working.since) }
const HANDS_BUSY = ['work', 'ask', 'wait'];
function changeMoment({ moment, agent }) {
  if (moment === working.moment) { working.agent = agent; return }
  leaveMoment();
  Object.assign(working, { before: working.held > 0.5 && HANDS_BUSY.includes(working.moment) ? working.moment : '', moment, agent, since: working.time });
}
function forgetMoment() { leaveMoment(); working.moment = '' }
const untilGone = held => held < 0.02 ? 0 : held;
function moveWork(passed, now) {
  const wanted = momentShown(), isListening = hearsMusic();
  working.time += passed / 1000;
  if (wanted.moment) changeMoment(wanted);
  // Called, he drops everything at once: there is nowhere for it out of his seat.
  if (!ball.classList.contains('home')) { working.held = hearing.held = 0; forgetMoment(); return }
  working.held = wanted.moment ? 1 : untilGone(nearing(working.held, 0, passed, LETS_GO_MS));
  if (!working.held) forgetMoment();
  hearing.held = untilGone(nearing(hearing.held, isListening ? 1 : 0, passed, LETS_GO_MS));
  if (isListening && !hearing.held) hearing.held = 0.03;
  // The bars are measured only while they are in view: without them he keeps a beat of his own.
  const isHeard = now - hearing.heardAt < HEARD_LATELY_MS;
  hearing.beat = nearing(hearing.beat, isHeard ? hearing.bass : Math.max(0, Math.sin(working.time * 2 * Math.PI * 0.9)) * 0.6, passed, BEAT_FOLLOWS_MS);
}
/* for less motion: one picture of what goes on, and none of the party */
function stillWork() {
  const wanted = momentShown();
  Object.assign(working, { ...wanted, before: 'work', since: working.time - STILL_AT_WORK, held: wanted.moment ? 1 : 0 });
  Object.assign(hearing, { held: hearsMusic() ? 1 : 0, beat: 0 });
}
/* what a still ball is dressed for, to be drawn again when it changes */
const stillWorkName = () => !lessMotion.matches ? '' : [momentShown().moment && `${momentShown().moment}:${momentShown().agent}:${workInUse()}`, hearsMusic() && 'phones'].filter(Boolean).join(' ');

/* ---------- dressing the ball ---------- */
const layersOf = canvas => [canvas.previousElementSibling, canvas.nextElementSibling];
function putOn(canvas, back, front, agent = '') {
  if ((canvas.wears ?? '') === back + front) return;
  canvas.wears = back + front;
  layersOf(canvas).forEach((layer, i) => { layer.innerHTML = i ? front : back; layer.setAttribute('class', 'worn of-' + agent) });
}
/* `held` softens what is let go in the middle */
const heldPose = (pose, held) => ({ ...pose, across: pose.across * held, away: pose.away * held, tilt: pose.tilt * held, wide: 1 + (pose.wide - 1) * held, tall: 1 + (pose.tall - 1) * held, gaze: pose.gaze.map(look => look * held), blink: pose.blink * held, loud: pose.loud * held, turned: pose.turned });
function addPoses(one, other) {
  return { ...one, across: one.across + other.across, away: one.away + other.away, tilt: one.tilt + other.tilt, wide: one.wide * other.wide, tall: one.tall * other.tall, blink: Math.max(one.blink, other.blink) };
}
/* he nods with the lowest sounds, less while he also works */
function nodding() {
  const share = hearing.held * (working.held ? 0.4 : 1), sway = Math.sin(working.time * 2.8);
  return { ...STANDS(), away: hearing.beat * 0.05 * share, tall: 1 - hearing.beat * 0.05 * share, wide: 1 + hearing.beat * 0.035 * share, tilt: sway * 5 * share, blink: working.held ? 0 : 0.7 * upAndDown(3, 3.3, 5.4, 5.7, working.time % 7) * share };
}
const islandFar = () => cfg.shape === 'notch' ? NOTCH_FAR : ISLAND_FAR;
const fading = (drawing, held) => held < 1 && drawing ? `<g opacity="${inShort(held)}">${drawing}</g>` : drawing;
/* the ball in use: `rest` is how it stands by itself */
function dressForWork(rest) {
  if (!working.held && !hearing.held) { putOn(ballCanvas, '', ''); return { pose: rest } }
  const { pose, back, front } = working.held ? sceneAt(workInUse(), { ...working, since: working.time - working.since, edge: islandFar(), isLow: cfg.pos === 'bottom' }) : { pose: STANDS(), back: '', front: '' };
  const work = heldPose(pose, working.held), stands = addPoses(addPoses(rest, work), nodding()), wire = phonesWire(islandFar());
  // With both hands on a wire already, the song comes through the air.
  const cable = working.held ? '' : wireDrawn(wire) + lightOnWire(wire, 1 - working.time * 0.9 % 1, 'var(--art-ink,#ffd9c6)') + notesDrawn(working.time);
  const phones = hearing.held ? fading(cable + phonesDrawn(placedAs(stands)), hearing.held) : '';
  putOn(ballCanvas, fading(back, working.held), phones + fading(front, working.held), working.agent);
  return { pose: stands, work };
}
/* where the ball is, for what is worn on it */
function placedAs({ across, away, wide, tall, tilt }) {
  const down = cfg.pos === 'bottom' ? -away : away;
  return `translate(${inShort(across * 54)} ${inShort(down * 54)}) rotate(${inShort(tilt)}) scale(${inShort(wide)} ${inShort(tall)})`;
}
/* the ones that show each scene in the settings, each at another point of it */
const PREVIEWS_APART = 1.3;
const isPreviewDue = (canvas, now) => now - (canvas.dressedAt ?? 0) >= WORK_STEP_MS - 1;
function dressPreview(canvas, name, now) {
  const at = Object.keys(WORK_SCENES).indexOf(name), since = lessMotion.matches ? STILL_AT_WORK : now / 1000 + at * PREVIEWS_APART;
  const { pose, back, front } = sceneAt(name, { moment: 'work', before: 'work', since: since % 600 + STARTS_IN, agent: 'claude', edge: ISLAND_FAR, isLow: cfg.pos === 'bottom' });
  canvas.dressedAt = now;
  putOn(canvas, back, front, 'claude');
  return pose;
}
/* what the mouse asks for wins over the work */
function eyesAtWork(eyes, { gaze, blink }) {
  if (!cfg.rick.eyes) return eyes;
  const [across, up] = eyes.gaze ?? [0, 0], free = 1 - Math.min(1, gazeHeld);
  return { ...eyes, gaze: [across + gaze[0] * free, up + gaze[1] * free], blink: Math.max(eyes.blink ?? 0, blink) };
}
/* what he holds goes over the ball, and what bursts goes behind it */
const workLayer = () => '<svg class="worn" viewBox="-27 -27 54 54" aria-hidden="true"></svg>';
const dressable = canvas => workLayer() + canvas + workLayer();
ballCanvas.insertAdjacentHTML('beforebegin', workLayer()); ballCanvas.insertAdjacentHTML('afterend', workLayer());
