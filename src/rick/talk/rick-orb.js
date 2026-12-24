/* The presence of Rick: a ball of light. It turns while he thinks and stays still the rest of the time, because each
   picture of it costs drawing the window again. */

const ORB_EVERY_MS = 1000 / 30;
const ORB_LIGHTS = [['255,138,102', 0], ['255,196,107', 1.7], ['255,93,143', 3.3], ['95,212,230', 4.8]];
/* amber while nothing is asked, so it is never forgotten */
const FREE_LIGHTS = [['255,176,46', 0], ['255,214,102', 1.7], ['255,138,61', 3.3], ['255,236,170', 4.8]];
function drawOrb(canvas, turned, isThinking) {
  const size = canvas.clientWidth, ratio = devicePixelRatio * 1.5, ink = canvas.getContext('2d'), middle = size / 2, reach = size * (isThinking ? 0.27 : 0.29), lights = isFree() ? FREE_LIGHTS : ORB_LIGHTS;
  if (!size) return;
  if (canvas.width !== Math.round(size * ratio)) canvas.width = canvas.height = Math.round(size * ratio);
  ink.setTransform(ratio, 0, 0, ratio, 0, 0); ink.clearRect(0, 0, size, size); ink.save(); ink.beginPath();
  for (let i = 0; i <= 60; i++) {
    const at = i / 60 * Math.PI * 2, far = reach * (1 + 0.018 * Math.sin(at * 3 + turned) + 0.016 * Math.sin(at * 2 - turned * 1.4));
    ink.lineTo(middle + Math.cos(at) * far, middle + Math.sin(at) * far);
  }
  ink.closePath();
  // Its own shadow melts the edge into the black.
  ink.shadowColor = `rgba(${lights[2][0]},.95)`; ink.shadowBlur = size * 0.13 * ratio; ink.fillStyle = `rgba(${lights[2][0]},.9)`; ink.fill(); ink.shadowBlur = 0; ink.clip();
  ink.fillStyle = isFree() ? '#4a2a08' : '#4a1030'; ink.fillRect(0, 0, size, size); ink.globalCompositeOperation = 'lighter';
  lights.forEach(([color, start], i) => {
    const at = turned * (i % 2 ? -0.8 : 1) + start, away = reach * 0.66, x = middle + Math.cos(at) * away, y = middle + Math.sin(at) * away * (i % 2 ? 1 : 0.75), light = ink.createRadialGradient(x, y, 0, x, y, reach * 1.05);
    light.addColorStop(0, `rgba(${color},.74)`); light.addColorStop(0.5, `rgba(${color},.24)`); light.addColorStop(1, `rgba(${color},0)`);
    ink.fillStyle = light; ink.fillRect(0, 0, size, size);
  });
  ink.restore();
}
let orbFrame = 0, orbTurned = 0.6, orbDrawnAt = 0;
function turnOrb(now) {
  const canvas = view?.querySelector('canvas.orb');
  orbFrame = 0;
  if (!canvas) return;
  // Still, one picture is enough until it changes colour.
  if (canvas.dataset.thinks !== 'true' && canvas.drawnFree === isFree()) return;
  canvas.drawnFree = isFree();
  const isThinking = canvas.dataset.thinks === 'true' && !lessMotion.matches;
  if (now - orbDrawnAt >= ORB_EVERY_MS || !isThinking) { orbTurned += isThinking ? Math.min(0.1, (now - orbDrawnAt) / 1000) * 5 : 0; orbDrawnAt = now; drawOrb(canvas, orbTurned, isThinking) }
  if (isThinking) orbFrame = requestAnimationFrame(turnOrb);
}
const wakeOrb = () => { if (!orbFrame) orbFrame = requestAnimationFrame(turnOrb) };
/* a new one is empty until drawn, so asking for it is what starts the drawing */
function orb(isThinking) { wakeOrb(); return `<canvas class="orb" data-thinks="${isThinking}" aria-hidden="true"></canvas>` }
