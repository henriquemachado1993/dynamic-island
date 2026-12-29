/* The presence of Rick: a ball of light, and how it moves is what he is doing. Still, the microphone is closed; it drifts
   while the microphone is open, swells with the voice he hears, and turns while he thinks. Each picture of it costs
   drawing the window again, so it moves only then, as smoothly as the user chose (motion.js). */

/* after standing still, or when the computer was busy, it goes on and does not jump */
const LONGEST_STEP_MS = 50;
/* it wakes this long before the next picture is due, to still catch the right one of the monitor */
const WAKES_BEFORE_MS = 9;
/* one turn of its lights, in radians a second */
const ORB_TURNS = { still: 0, drifting: 0.9, hearing: 1.6, thinking: 5 };
/* where each of its lights begins, in radians */
const LIGHTS_BEGIN = [0, 1.7, 3.3, 4.8];
const castShadow = (ink, color, blur) => { ink.shadowColor = color; ink.shadowBlur = blur; ink.fill() };
/* `loud` is how much it swells, from 0 to 1 */
function drawLights(canvas, mode, turned, loud = 0, face = null) {
  const size = canvas.clientWidth, ratio = devicePixelRatio * 1.5, ink = canvas.getContext('2d'), middle = size / 2, reach = size * 0.29 * (1 + loud * 0.24), { base, lights } = MODE_COLORS[mode];
  if (!size) return;
  if (canvas.width !== Math.round(size * ratio)) canvas.width = canvas.height = Math.round(size * ratio);
  ink.setTransform(ratio, 0, 0, ratio, 0, 0); ink.clearRect(0, 0, size, size); ink.save(); ink.beginPath();
  for (let i = 0; i <= 60; i++) {
    const at = i / 60 * Math.PI * 2, far = reach * (1 + (0.018 + loud * 0.03) * Math.sin(at * 3 + turned) + 0.016 * Math.sin(at * 2 - turned * 1.4));
    ink.lineTo(middle + Math.cos(at) * far, middle + Math.sin(at) * far);
  }
  ink.closePath();
  // It sits straight on the wallpaper: a dark shadow lifts it from a light one, and a little of its own light softens the edge.
  ink.fillStyle = `rgb(${lights[2]})`; ink.shadowOffsetY = size * 0.018 * ratio; castShadow(ink, 'rgba(0,0,0,.45)', size * 0.075 * ratio);
  ink.shadowOffsetY = 0; castShadow(ink, `rgba(${lights[2]},.95)`, size * 0.033 * ratio); ink.shadowBlur = 0; ink.clip();
  ink.fillStyle = base; ink.fillRect(0, 0, size, size); ink.globalCompositeOperation = 'lighter';
  lights.forEach((color, i) => {
    const at = turned * (i % 2 ? -0.8 : 1) + LIGHTS_BEGIN[i], away = reach * 0.66, x = middle + Math.cos(at) * away, y = middle + Math.sin(at) * away * (i % 2 ? 1 : 0.75), light = ink.createRadialGradient(x, y, 0, x, y, reach * 1.05);
    light.addColorStop(0, `rgba(${color},.74)`); light.addColorStop(0.5, `rgba(${color},.24)`); light.addColorStop(1, `rgba(${color},0)`);
    ink.fillStyle = light; ink.fillRect(0, 0, size, size);
  });
  if (face) { ink.globalCompositeOperation = 'source-over'; drawEyes(ink, { middle, reach, ratio, turned, loud, ...face }) }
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

let orbFrame = 0, orbTimer = 0, orbTurned = 0.6, orbSpeed = 0, orbDrawnAt = 0, orbLoud = 0, orbThinks = 0, previewTurned = 3, voiceLoud = 0;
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
  orbThinks = nearing(orbThinks, mood === 'thinking' ? 1 : 0, passed, 300);
  orbSpeed = nearing(orbSpeed, turnsOfLook(lookInUse(), mood), passed, 220);
  orbTurned += passed / 1000 * orbSpeed;
  previewTurned += passed / 1000 * LOOK_TURNS.drifting;
}
/* a picture of one that stands still is good until one of these changes */
const pictureOf = (mode = modeInUse(), look = lookInUse()) => [mode, look, cfg.rick.eyes ? 'eyes' : ''].join(' ').trim();
function turnOrb(now) {
  orbFrame = 0;
  const mood = lessMotion.matches ? 'still' : orbMood(), orbs = orbsShown(), every = msBetweenPictures();
  const hasPreviews = !lessMotion.matches && orbs.some(({ dataset }) => dataset.look), isLively = mood !== 'still' || hasPreviews;
  const isBallMoving = mood !== 'still' || orbLoud > 0.02 || orbSpeed > 0.05 || orbThinks > 0.01 || areEyesMoving(), isMoving = isBallMoving || hasPreviews, passed = now - orbDrawnAt, isDue = isMoving && passed >= every - 1;
  if (isDue) {
    moveOrb(mood, Math.min(passed, LONGEST_STEP_MS)); moveEyes(Math.min(passed, LONGEST_STEP_MS), now, isLively);
    // Counted from when it was due, or a rate the monitor cannot divide would come out lower.
    orbDrawnAt = passed < every * 2 ? orbDrawnAt + every : now;
  }
  // Still, one picture is enough until it changes colour. One that only shows a mode to choose never moves.
  for (const orb of orbs) {
    const { mode: shows, look: offered } = orb.dataset, mode = shows || modeInUse(), look = offered || lookInUse(), drawnAs = pictureOf(mode, look);
    if ((!isDue || shows) && orb.drawnAs === drawnAs) continue;
    orb.drawnAs = drawnAs;
    drawLook(orb, look, mode, shows ? { turned: 3 } : offered ? { turned: previewTurned, ...eyesOver(orb) } : { turned: orbTurned, loud: orbLoud, thinks: orbThinks, ...eyesOver(orb) });
  }
  if (!isMoving || !orbs.length) return;
  const rest = orbDrawnAt + every - now - WAKES_BEFORE_MS;
  if (rest > 0) orbTimer = setTimeout(wakeOrb, rest); else wakeOrb();
}
function wakeOrb() { clearTimeout(orbTimer); if (!orbFrame) orbFrame = requestAnimationFrame(turnOrb) }
/* a new one is empty until drawn, so asking for it is what starts the drawing */
function orb(mode = '', look = '') { wakeOrb(); return `<canvas class="orb" data-mode="${mode}" data-look="${look}" aria-hidden="true"></canvas>` }

/* where he is called: a click opens the microphone */
const ballButton = inside => `<button class="ball-button" data-do="rickball" aria-label="${tr('rick.voice_open')}" data-tip="${tr('rick.voice_open')}">${inside}</button>`;
const ballPlace = () => ballButton(`<span class="ball-place${rickEars && lessMotion.matches ? ' is-open' : ''}"></span>`);
