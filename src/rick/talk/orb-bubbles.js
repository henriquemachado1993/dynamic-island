/* Metaballs: bubbles that join and part. The effect is of Paper Shaders (metaballs-shader.js). They swell with the voice and
   get thinner while he thinks. As the form changes, his eyes stay where it is largest. */

const BUBBLES = 13, BUBBLE_ZOOM = 1.12, BUBBLE_COLORS = [0, 1, 2, 1];
const BUBBLE_CORNERS = '#version 300 es\nlayout(location=0) in vec2 a;uniform float u_z;out vec2 v_objectUV;void main(){gl_Position=vec4(a,0.,1.);v_objectUV=a*.5/u_z;}';
const BUBBLE_VALUES = ['u_z', 'u_time', 'u_colors[0]', 'u_colorsCount', 'u_colorBack', 'u_count', 'u_size'];
/* The effect takes its chance from a picture. Always the same one, because the eyes read it too. */
const CHANCE_SIDE = 128;
let bubbleChance = null;
function chancePicture() { let seed = 7; return bubbleChance ??= new Uint8Array(CHANCE_SIDE * CHANCE_SIDE * 4).map(() => (seed = seed * 16807 % 2147483647) % 256) }

/* as in orb-looks.js: undefined until needed, and null without a graphics card */
let bubblePainter;
function makeBubblePainter() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl || isDrawnByProcessor(gl)) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, BUBBLE_CORNERS], [gl.FRAGMENT_SHADER, METABALLS_SHADER]]) { const shader = gl.createShader(kind); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader) }
  canvas.width = canvas.height = 1;
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('bubbles of Rick', gl.getProgramInfoLog(program)); return null }
  gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, CHANCE_SIDE, CHANCE_SIDE, 0, gl.RGBA, gl.UNSIGNED_BYTE, chancePicture());
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  canvas.addEventListener('webglcontextlost', () => { bubblePainter = undefined; setTimeout(wakeOrb, 1000) });
  return { canvas, gl, at: Object.fromEntries(BUBBLE_VALUES.map(name => [name, gl.getUniformLocation(program, name)])) };
}
const canPaintBubbles = () => (bubblePainter ??= makeBubblePainter()) !== null;

/* ---------- where the bubbles are: the same sums of the effect ---------- */
const chanceAt = (x, y) => chancePicture()[((y & CHANCE_SIDE - 1) * CHANCE_SIDE + (x & CHANCE_SIDE - 1)) * 4] / 255;
/* between two points of the picture, as the graphics card reads it */
function chanceOf(whole) {
  const x = (((whole / 100 + 0.5) % 1 + 1) % 1) * CHANCE_SIDE - 0.5, left = Math.floor(x), part = x - left, row = CHANCE_SIDE / 2;
  return ((chanceAt(left, row - 1) + chanceAt(left, row)) * (1 - part) + (chanceAt(left + 1, row - 1) + chanceAt(left + 1, row)) * part) / 2;
}
function bubbleNoise(x) { const whole = Math.floor(x), part = x - whole, eased = part * part * (3 - 2 * part); return chanceOf(whole) * (1 - eased) + chanceOf(whole + 1) * eased }
function bubblePlaces(time) {
  const moved = 0.2 * (time + 2503.4);
  return Array.from({ length: BUBBLES }, (_, i) => { const share = i / 20, turn = 2 * Math.PI * share, speed = 1 - 0.2 * share; return [0.9 * (bubbleNoise(turn * 10 + i + moved * speed) - 0.5), 0.9 * (bubbleNoise(turn * 20 + i - moved * speed) - 0.5)] });
}
/* the form is where this is over 0.4, and the more, the farther from its edge */
function bubbleDepth(places, size, x, y) {
  let sum = 0;
  for (const [bubbleX, bubbleY] of places) { const near = Math.min(1, Math.max(0, 1 - 0.5 * Math.hypot(x - bubbleX, y - bubbleY)) ** (45 - 30 * size) * size ** 0.2); sum += near * near * (3 - 2 * near) }
  return sum;
}

/* ---------- his eyes on it ---------- */
const EYES_APART = 0.27 * 0.29 / BUBBLE_ZOOM, EYE_TALL = 0.05, EYES_OUTSIDE = 0.6, EYE_STEP_MS = 1000 / 60, EYES_ARRIVE_MS = 70;
/* the eyes go little by little to where both fit better, and jump only when they would fall outside */
function seatEyes(canvas, time, size, now) {
  const places = bubblePlaces(time), fits = (x, y) => Math.min(...[-1, 1].flatMap(side => [-1, 1].map(end => bubbleDepth(places, size, x + side * EYES_APART, y + end * EYE_TALL))));
  const isNew = !canvas.eyeSeat, seat = canvas.eyeSeat ??= { x: 0, y: 0, shownX: 0, shownY: 0, at: now }, passed = Math.min(now - seat.at, LONGEST_STEP_MS), step = 0.008 * passed / EYE_STEP_MS;
  let best = fits(seat.x, seat.y);
  const tryAt = (x, y, better) => { const depth = fits(x, y); if (depth > best + better) { best = depth; seat.x = x; seat.y = y } };
  if (isNew || best < EYES_OUTSIDE) { for (let x = -8; x <= 8; x++) for (let y = -8; y <= 8; y++) tryAt(x / 20, y / 20, 0.03) }
  else if (step) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tryAt(seat.x + x * step, seat.y + y * step, 0.002);
  seat.at = now;
  seat.shownX = isNew ? seat.x : nearing(seat.shownX, seat.x, passed, EYES_ARRIVE_MS); seat.shownY = isNew ? seat.y : nearing(seat.shownY, seat.y, passed, EYES_ARRIVE_MS);
  return [seat.shownX * BUBBLE_ZOOM, seat.shownY * BUBBLE_ZOOM];
}
/* they look less far than on a ball, to stay on the bubble */
function drawBubbleEyes(ink, side, [across, up], { turned, loud, thinks, gaze, blink }) {
  const reach = side * 0.29, lookX = gaze[0] * 0.16 + thinks * 0.1 * Math.sin(turned * 0.9), lookY = gaze[1] * 0.16 + thinks * 0.12, wide = reach * 0.105, tall = reach * 0.235 * Math.max(0.12, (1 - blink) * (1 + loud * 0.35) * (1 - thinks * 0.25));
  ink.shadowColor = 'rgba(0,0,0,.5)'; ink.shadowBlur = reach * 0.16; ink.fillStyle = '#fff';
  for (const eye of [-1, 1]) { ink.beginPath(); ink.roundRect(side / 2 + across * side + reach * (lookX + eye * 0.27) - wide, side / 2 - up * side - reach * (lookY + 0.04) - tall, 2 * wide, 2 * tall, Math.min(wide, tall)); ink.fill() }
  ink.shadowBlur = 0;
}
function paintBubbles(target, mode, { turned, loud = 0, thinks = 0, gaze = [0, 0], blink = 0 }, now = performance.now()) {
  const side = Math.round(target.clientWidth * devicePixelRatio * 1.5), { lights, energy } = VIVID_MODES[mode], time = turned * (1.6 + energy), size = 0.62 + loud * 0.3 - thinks * 0.16;
  if (!side || !canPaintBubbles()) return;
  const { canvas, gl, at } = bubblePainter;
  if (canvas.width < side) canvas.width = canvas.height = side;
  gl.viewport(0, 0, side, side);
  for (const [name, value] of Object.entries({ u_z: BUBBLE_ZOOM, u_time: time, u_colorsCount: BUBBLE_COLORS.length, u_count: BUBBLES, u_size: size })) gl.uniform1f(at[name], value);
  gl.uniform4fv(at['u_colors[0]'], BUBBLE_COLORS.flatMap(i => [...shaderColor(lights[i]), 1])); gl.uniform4f(at.u_colorBack, 0, 0, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== side) target.width = target.height = side;
  const ink = target.getContext('2d');
  ink.setTransform(1, 0, 0, 1, 0, 0); ink.clearRect(0, 0, side, side);
  ink.shadowColor = 'rgba(0,0,0,.4)'; ink.shadowBlur = side * 0.05; ink.drawImage(canvas, 0, canvas.height - side, side, side, 0, 0, side, side); ink.shadowBlur = 0;
  if (cfg.rick.eyes) drawBubbleEyes(ink, side, seatEyes(target, time, size, now), { turned, loud, thinks, gaze, blink });
}
