/* The looks of Rick's ball. The lights are the first one, drawn on the page; the others are drawn by the graphics card
   (orb-shader.js), and where there is none he goes back to the lights by himself: without one they would take a whole core. */

/* what each one is called in the shader. The lights and the bubbles (orb-bubbles.js) are not there. */
const ORB_LOOKS = { lights: null, smooth: 1, metal: 0, hole: 2, bubbles: null };
const isVividLook = look => look !== 'lights';
/* a turn of theirs, in the seconds of the shader for each second. The lights have their own (ORB_TURNS). */
const LOOK_TURNS = { still: 0, drifting: 0.8, hearing: 1.3, thinking: 2.6 };
const turnsOfLook = (look, mood) => isVividLook(look) ? LOOK_TURNS[mood] * (0.65 + 0.35 * VIVID_MODES[modeInUse()].energy) : ORB_TURNS[mood];

/* undefined until someone needs it, and null where there is no graphics card */
let lookPainter;
const SHADER_VALUES = ['R', 'T', 'L', 'K', 'E', 'W', 'BL', 'EY', 'S', 'B', 'M', 'C[0]'];
const COVERS_ALL = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}';
const shaderColor = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
/* The browser may draw without a card, with the processor, and does not always admit it when asked: its name tells. */
const DRAWN_BY_PROCESSOR = /swiftshader|llvmpipe|basic render|software/i;
function isDrawnByProcessor(gl) {
  const about = gl.getExtension('WEBGL_debug_renderer_info');
  return DRAWN_BY_PROCESSOR.test(String(gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
}
function makeLookPainter() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl || isDrawnByProcessor(gl)) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, COVERS_ALL], [gl.FRAGMENT_SHADER, ORB_SHADER]]) { const shader = gl.createShader(kind); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader) }
  // A new one is wider than it is tall, and it has to be a square that only grows.
  canvas.width = canvas.height = 1;
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('ball of Rick', gl.getProgramInfoLog(program)); return null }
  gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  // The driver may restart, or the computer sleep: it is made again the next time.
  canvas.addEventListener('webglcontextlost', () => { lookPainter = undefined; setTimeout(wakeOrb, 1000) });
  return { canvas, gl, at: Object.fromEntries(SHADER_VALUES.map(name => [name, gl.getUniformLocation(program, name)])) };
}
const canPaintLooks = () => (lookPainter ??= makeLookPainter()) !== null;
const canDraw = look => !isVividLook(look) || (look === 'bubbles' ? canPaintBubbles() : canPaintLooks());
const lookInUse = () => { const { look } = cfg.rick; return look && Object.hasOwn(ORB_LOOKS, look) && canDraw(look) ? look : 'lights' };

function paintLook(target, look, mode, { turned, loud = 0, thinks = 0, gaze = [0, 0], blink = 0 }) {
  const size = Math.round(target.clientWidth * devicePixelRatio * 1.5), { base, lights, energy } = VIVID_MODES[mode];
  if (!size || !canPaintLooks()) return;
  const { canvas, gl, at } = lookPainter;
  // It only grows, and each ball takes a corner of it: made again for each size, it cost more than the drawing.
  if (canvas.width < size) canvas.width = canvas.height = size;
  gl.viewport(0, 0, size, size); gl.uniform2f(at.R, size, size); gl.uniform1i(at.S, ORB_LOOKS[look]);
  for (const [name, value] of Object.entries({ T: turned, L: loud, K: thinks, E: energy, W: 1, BL: blink, EY: cfg.rick.eyes ? 1 : 0 })) gl.uniform1f(at[name], value);
  gl.uniform3fv(at.B, shaderColor(base)); gl.uniform3fv(at['C[0]'], lights.flatMap(shaderColor)); gl.uniform2f(at.M, ...gaze);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== size) target.width = target.height = size;
  const ink = target.getContext('2d');
  ink.setTransform(1, 0, 0, 1, 0, 0); ink.clearRect(0, 0, size, size); ink.drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, size, size);
}
function drawLook(canvas, look, mode, state) {
  if (look === 'bubbles') return paintBubbles(canvas, mode, state);
  if (isVividLook(look)) return paintLook(canvas, look, mode, state);
  const { turned, loud = 0, thinks = 0, gaze = [0, 0], blink = 0 } = state;
  drawLights(canvas, mode, turned, loud, cfg.rick.eyes ? { thinks, gaze, blink } : null);
}
