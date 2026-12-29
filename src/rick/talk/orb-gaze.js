/* The eyes of Rick: they look at the mouse when it is close to the island, and blink. Rust tells where it is (gaze.rs), only
   while they are on. With nothing moving he blinks no more, so nothing is drawn. */

const LOOKS_WITHIN = 160, BLINK_MS = 170, BLINKS_AFTER_MS = 1800, BLINKS_WITHIN_MS = 3200;
/* where the mouse is, how much he looks at it, from 0 to 1, and how closed the eyes are */
let mousePlace = null, gazePlace = null, gazeHeld = 0, eyesClosed = 0, blinksAt = 0;
const areEyesMoving = () => cfg.rick.eyes && !lessMotion.matches && (eyesClosed > 0 || (mousePlace ? gazeHeld < 0.99 || Math.hypot(mousePlace[0] - gazePlace[0], mousePlace[1] - gazePlace[1]) > 1 : gazeHeld > 0.01));
function moveEyes(passed, now, isLively) {
  if (!cfg.rick.eyes) return;
  if (mousePlace) gazePlace = (gazePlace ?? mousePlace).map((at, i) => nearing(at, mousePlace[i], passed, 90));
  gazeHeld = nearing(gazeHeld, mousePlace ? 1 : 0, passed, 140);
  if (isLively && now > blinksAt + BLINK_MS) blinksAt = now + BLINKS_AFTER_MS + Math.random() * BLINKS_WITHIN_MS;
  eyesClosed = now < blinksAt || now > blinksAt + BLINK_MS ? 0 : Math.sin((now - blinksAt) / BLINK_MS * Math.PI);
}
/* how this ball looks: from its middle to the mouse, and up on the screen is up for him */
function eyesOver(canvas) {
  if (!cfg.rick.eyes || !gazePlace || gazeHeld < 0.01) return { blink: eyesClosed };
  const { x, y, width, height } = canvas.getBoundingClientRect(), across = gazePlace[0] - x - width / 2, up = y + height / 2 - gazePlace[1], far = Math.hypot(across, up) || 1, held = Math.min(1, far / LOOKS_WITHIN) * gazeHeld;
  return { gaze: [across / far * held, up / far * held], blink: eyesClosed };
}
/* over the lights, which are drawn on the page. The other looks have the same ones in the shader. */
function drawEyes(ink, { middle, reach, ratio, turned, loud, thinks, gaze, blink }) {
  const across = gaze[0] * 0.34 + thinks * 0.2 * Math.sin(turned * 0.9), up = gaze[1] * 0.34 + thinks * 0.3, open = Math.max(0.12, (1 - blink) * (1 + loud * 0.35) * (1 - thinks * 0.25));
  ink.shadowColor = 'rgba(40,0,30,.55)'; ink.shadowBlur = reach * 0.16 * ratio; ink.fillStyle = '#fff';
  for (const side of [-1, 1]) {
    const wide = reach * 0.105 * (1 - 0.35 * Math.abs(across + side * 0.2)), tall = reach * 0.235 * open;
    ink.beginPath(); ink.roundRect(middle + reach * (across + side * 0.27) - wide, middle - reach * (up + 0.04) - tall, 2 * wide, 2 * tall, Math.min(wide, tall)); ink.fill();
  }
}
let isGazeAsked = false;
function tellGaze() {
  const on = cfg.rick.on && !!cfg.rick.eyes && !lessMotion.matches;
  if (on !== isGazeAsked) { isGazeAsked = on; invoke('rick_gaze', { on }) }
}
listen('gaze', place => { mousePlace = place; wakeOrb() });
