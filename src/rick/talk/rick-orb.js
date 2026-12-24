/* The presence of Rick: a ball of light, and how it moves is what he is doing. Still, the microphone is closed; it drifts
   while the microphone is open, swells with the voice he hears, and turns while he thinks. Each picture of it costs
   drawing the window again, so it moves only then, as smoothly as the user chose (motion.js). */

/* after standing still, or when the computer was busy, it goes on and does not jump */
const LONGEST_STEP_MS = 50;
/* it wakes this long before the next picture is due, to still catch the right one of the monitor */
const WAKES_BEFORE_MS = 9;
/* one turn of its lights, in radians a second */
const ORB_TURNS = { still: 0, drifting: 0.9, hearing: 1.6, thinking: 5 };
/* as vivid as they show, so the ball needs no filter over it */
const ORB_LIGHTS = [['255,143,85', 0], ['255,216,72', 1.7], ['255,85,166', 3.3], ['59,249,255', 4.8]];
/* amber while nothing is asked, so it is never forgotten */
const FREE_LIGHTS = [['255,193,0', 0], ['255,239,57', 1.7], ['255,145,20', 3.3], ['255,255,157', 4.8]];
/* `loud` is how much it swells, from 0 to 1 */
function drawOrb(canvas, turned, loud = 0) {
  const size = canvas.clientWidth, ratio = devicePixelRatio * 1.5, ink = canvas.getContext('2d'), middle = size / 2, reach = size * 0.29 * (1 + loud * 0.24), lights = isFree() ? FREE_LIGHTS : ORB_LIGHTS;
  if (!size) return;
  if (canvas.width !== Math.round(size * ratio)) canvas.width = canvas.height = Math.round(size * ratio);
  ink.setTransform(ratio, 0, 0, ratio, 0, 0); ink.clearRect(0, 0, size, size); ink.save(); ink.beginPath();
  for (let i = 0; i <= 60; i++) {
    const at = i / 60 * Math.PI * 2, far = reach * (1 + (0.018 + loud * 0.03) * Math.sin(at * 3 + turned) + 0.016 * Math.sin(at * 2 - turned * 1.4));
    ink.lineTo(middle + Math.cos(at) * far, middle + Math.sin(at) * far);
  }
  ink.closePath();
  // Its own shadow melts the edge into the black.
  ink.shadowColor = `rgba(${lights[2][0]},.95)`; ink.shadowBlur = size * 0.13 * ratio; ink.fillStyle = `rgba(${lights[2][0]},.9)`; ink.fill(); ink.shadowBlur = 0; ink.clip();
  ink.fillStyle = isFree() ? '#612d00' : '#690b3f'; ink.fillRect(0, 0, size, size); ink.globalCompositeOperation = 'lighter';
  lights.forEach(([color, start], i) => {
    const at = turned * (i % 2 ? -0.8 : 1) + start, away = reach * 0.66, x = middle + Math.cos(at) * away, y = middle + Math.sin(at) * away * (i % 2 ? 1 : 0.75), light = ink.createRadialGradient(x, y, 0, x, y, reach * 1.05);
    light.addColorStop(0, `rgba(${color},.74)`); light.addColorStop(0.5, `rgba(${color},.24)`); light.addColorStop(1, `rgba(${color},0)`);
    ink.fillStyle = light; ink.fillRect(0, 0, size, size);
  });
  ink.restore();
}
const orbMood = () => (rickBusy() && !rickTalk.ask) || rickEars?.stage === 'writing' ? 'thinking' : rickEars?.stage === 'hearing' ? 'hearing' : rickEars ? 'drifting' : 'still';

/* One ball goes between its seat (rick-seat.js) and the views that keep a place for it, so it is never swapped. It lives
   beside the island, and not in it, or its edge would cut the ball on the way. */
const ball = document.createElement('div'), ballCanvas = document.createElement('canvas');
ball.className = 'rick-ball off'; ball.setAttribute('aria-hidden', 'true'); ball.append(ballCanvas); frame.append(ball);
const BALL_ROOM = 36;
function placeBall() {
  const place = view.querySelector('.ball-place'), isHome = !place && isBallHome(), wasOff = ball.classList.contains('off');
  ball.classList.toggle('off', !place && !isHome);
  if (!place && !isHome) return wakeOrb();
  // It appears where it has to be, without a way to get there.
  if (wasOff) ball.style.transition = 'none';
  ball.classList.toggle('home', isHome);
  if (isHome) ball.style.translate = ball.style.scale = ''; else putBallOver(place);
  if (wasOff) { void ball.offsetWidth; ball.style.transition = '' }
  wakeOrb();
}
function putBallOver(place) {
  let x = (place.offsetWidth - view.offsetWidth) / 2, y = place.offsetHeight / 2;
  for (let at = place; at && at !== view; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop }
  // The view stands on the edge of the screen, so that is where it is measured from.
  if (cfg.pos === 'bottom') y -= view.offsetHeight;
  ball.style.translate = `${x}px ${y}px`; ball.style.scale = place.offsetWidth / BALL_ROOM;
}

let orbFrame = 0, orbTimer = 0, orbTurned = 0.6, orbSpeed = 0, orbDrawnAt = 0, orbLoud = 0, voiceLoud = 0;
/* how loud the voice is now, from the program that hears */
const hearLoudness = loud => { voiceLoud = loud };
/* the ball that travels, and the one that stays in the first tab */
const orbsShown = () => [...ball.classList.contains('off') ? [] : [ballCanvas], ...view?.querySelectorAll('canvas.orb') ?? []];
/* how near `from` gets to `to` after some time, the same at any number of pictures a second */
const nearing = (from, to, passed, slowness) => from + (to - from) * (1 - Math.exp(-passed / slowness));
function moveOrb(mood, passed) {
  const loud = mood === 'hearing' ? voiceLoud : 0;
  // It swells faster than it calms down, like the voice does.
  orbLoud = nearing(orbLoud, loud, passed, loud > orbLoud ? 60 : 150);
  orbSpeed = nearing(orbSpeed, ORB_TURNS[mood], passed, 220);
  orbTurned += passed / 1000 * orbSpeed;
}
function turnOrb(now) {
  orbFrame = 0;
  const mood = lessMotion.matches ? 'still' : orbMood(), orbs = orbsShown(), every = msBetweenPictures();
  const isMoving = mood !== 'still' || orbLoud > 0.02 || orbSpeed > 0.05, passed = now - orbDrawnAt, isDue = isMoving && passed >= every - 1;
  if (isDue) {
    moveOrb(mood, Math.min(passed, LONGEST_STEP_MS));
    // Counted from when it was due, or a rate the monitor cannot divide would come out lower.
    orbDrawnAt = passed < every * 2 ? orbDrawnAt + every : now;
  }
  // Still, one picture is enough until it changes colour.
  for (const orb of orbs) if (isDue || orb.drawnFree !== isFree()) { orb.drawnFree = isFree(); drawOrb(orb, orbTurned, orbLoud) }
  if (!isMoving || !orbs.length) return;
  const rest = orbDrawnAt + every - now - WAKES_BEFORE_MS;
  if (rest > 0) orbTimer = setTimeout(wakeOrb, rest); else wakeOrb();
}
function wakeOrb() { clearTimeout(orbTimer); if (!orbFrame) orbFrame = requestAnimationFrame(turnOrb) }
/* a new one is empty until drawn, so asking for it is what starts the drawing */
function orb() { wakeOrb(); return '<canvas class="orb" aria-hidden="true"></canvas>' }

/* where he is called: a click opens the microphone */
const ballButton = inside => `<button class="ball-button" data-do="rickball" aria-label="${tr('rick.voice_open')}" title="${tr('rick.voice_open')}">${inside}</button>`;
const ballPlace = () => ballButton(`<span class="ball-place${rickEars && lessMotion.matches ? ' is-open' : ''}"></span>`);
