/* Draws a sky (sky-colors.js) on a canvas: what is in the air, moving slowly. Every part has its own strength, so one gives
   way to another instead of being swapped. */

const CLOUD_WIDTH = 256, CLOUD_HEIGHT = 128, CLOUD_STRETCH = 2.4, SPECKS = 110;
/* where a cloud begins and is whole in the noise, and where it fades at the top and at the bottom */
const CLOUD_KINDS = { thin: [0.5, 0.78, 0.05, 0.7], thick: [0.32, 0.72, 0.01, 0.6], mist: [0.2, 0.85, 0.2, 0.2] };
/* always the same numbers, so the stars do not change places */
function diceFrom(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647 }

/* smooth noise that meets itself at the sides, so a cloud can go by without end */
function cloudNoise(dice) {
  const sum = new Float32Array(CLOUD_WIDTH * CLOUD_HEIGHT);
  for (let cells = 4, share = 0.5; cells <= 64; cells *= 2, share /= 2) {
    const rows = cells + 2, heights = Array.from({ length: cells * rows }, dice), at = (x, y) => heights[y * cells + x % cells];
    for (let y = 0; y < CLOUD_HEIGHT; y++) {
      const down = y / CLOUD_HEIGHT * cells, row = Math.floor(down), v = eased(0, 1, down - row);
      for (let x = 0; x < CLOUD_WIDTH; x++) {
        const along = x / CLOUD_WIDTH * cells, col = Math.floor(along), u = eased(0, 1, along - col);
        sum[y * CLOUD_WIDTH + x] += share * ((at(col, row) * (1 - u) + at(col + 1, row) * u) * (1 - v) + (at(col, row + 1) * (1 - u) + at(col + 1, row + 1) * u) * v);
      }
    }
  }
  return sum;
}
function cloudPicture([from, to, top, bottom], dice) {
  const picture = document.createElement('canvas'), noise = cloudNoise(dice);
  picture.width = CLOUD_WIDTH; picture.height = CLOUD_HEIGHT;
  const ink = picture.getContext('2d'), dots = ink.createImageData(CLOUD_WIDTH, CLOUD_HEIGHT);
  noise.forEach((height, i) => {
    const y = Math.floor(i / CLOUD_WIDTH) / CLOUD_HEIGHT;
    dots.data.set([255, 255, 255, eased(from, to, height) * within(y / top) * within((1 - y) / bottom) * 255], i * 4);
  });
  ink.putImageData(dots, 0, 0);
  return picture;
}

const skyDice = diceFrom(7), specks = Array.from({ length: SPECKS }, () => ({ x: skyDice(), y: skyDice(), near: skyDice(), own: skyDice() }));
const cloudFills = {};
/* made once, the first time that kind is seen */
const cloudFill = (ink, kind) => cloudFills[kind] ??= ink.createPattern(cloudPicture(CLOUD_KINDS[kind], diceFrom(11 + kind.length)), 'repeat-x');
function drawClouds(ink, kind, width, top, height, gone, strength) {
  if (strength < 0.004) return;
  const fill = cloudFill(ink, kind);
  fill.setTransform(new DOMMatrix([height * CLOUD_STRETCH / CLOUD_WIDTH, 0, 0, height / CLOUD_HEIGHT, -gone, top]));
  ink.globalAlpha = strength; ink.fillStyle = fill; ink.fillRect(0, top, width, height);
}
function fillGlow(ink, { width, height }, x, y, reach, color, strength) {
  const glow = ink.createRadialGradient(x, y, 0, x, y, reach);
  glow.addColorStop(0, `rgba(${color},${strength})`); glow.addColorStop(0.35, `rgba(${color},${strength * 0.33})`); glow.addColorStop(1, `rgba(${color},0)`);
  ink.globalAlpha = 1; ink.fillStyle = glow; ink.fillRect(0, 0, width, height);
}
function drawGround(ink, { width, height }, { top, bottom }) {
  const ground = ink.createLinearGradient(0, 0, 0, height);
  ground.addColorStop(0, toHex(top)); ground.addColorStop(1, toHex(bottom));
  ink.globalAlpha = 1; ink.fillStyle = ground; ink.fillRect(0, 0, width, height);
}
function drawSun(ink, size, { sun, sunX, sunY }, time) {
  if (sun < 0.01) return;
  const x = size.width * sunX, y = Math.min(size.height, 520) * sunY;
  fillGlow(ink, size, x, y, 260 + Math.sin(time * 0.3) * 14, '255,222,155', 0.5 * sun);
  fillGlow(ink, size, x, y, 560, '255,232,180', 0.14 * sun);
}
function drawStars(ink, { width, height }, { stars }, time) {
  if (stars < 0.01) return;
  ink.fillStyle = '#fff';
  for (const { x, y, near, own } of specks.slice(0, 70)) {
    ink.globalAlpha = stars * (0.25 + near * 0.55) * (0.65 + 0.35 * Math.sin(time * (0.25 + own * 0.7) + x * 40));
    ink.beginPath(); ink.arc(x * width, y * height, 0.5 + near * 0.8, 0, 7); ink.fill();
  }
}
function drawRain(ink, { width, height }, { rain, wind }, time) {
  if (rain < 0.01) return;
  const lean = 0.1 + wind / 170, span = height + 60, room = width + 160;
  ink.strokeStyle = '#d4eaff'; ink.lineCap = 'round';
  for (const { x, y, near } of specks.slice(0, 80)) {
    const down = (y * span + time * (230 + near * 200)) % span - 30, along = ((x * room - down * lean) % room + room) % room - 20, long = 8 + near * 13;
    ink.globalAlpha = rain * (0.09 + near * 0.24); ink.lineWidth = 0.6 + near * 0.7;
    ink.beginPath(); ink.moveTo(along, down); ink.lineTo(along - long * lean, down + long); ink.stroke();
  }
}
function drawSnow(ink, { width, height }, { snow }, time, gone) {
  if (snow < 0.01) return;
  ink.fillStyle = '#fff';
  for (const { x, y, near, own } of specks.slice(0, 80)) {
    const along = (x * width + Math.sin(time * (0.2 + own * 0.3) + x * 30) * 14 + gone * 0.6) % (width + 10);
    ink.globalAlpha = snow * (0.3 + near * 0.5);
    ink.beginPath(); ink.arc(along, (y * (height + 20) + time * (9 + near * 17)) % (height + 20) - 10, 0.8 + near * 1.7, 0, 7); ink.fill();
  }
}
/* a faint light far away, slow enough to never be a flash */
const LIGHTNING_EVERY = 14, LIGHTNING_LASTS = 1.4;
function drawLightning(ink, size, { storm }, time) {
  const since = time % LIGHTNING_EVERY;
  if (storm < 0.01 || since > LIGHTNING_LASTS) return;
  fillGlow(ink, size, size.width * (0.2 + Math.floor(time / LIGHTNING_EVERY) * 0.37 % 0.65), 0, size.height * 0.8, '205,215,255', 0.15 * storm * Math.sin(since / LIGHTNING_LASTS * Math.PI));
}
/* `time` is in seconds and `gone` is how far the wind took the clouds */
function drawSky(ink, size, look, time, gone) {
  const { width, height } = size, tall = Math.min(height, 560), { thin, thick, mist } = look;
  drawGround(ink, size, look); drawSun(ink, size, look, time); drawStars(ink, size, look, time);
  for (const [kind, near, far] of [['thin', thin * 0.36, thin * 0.16], ['thick', thick * 0.24, thick * 0.17], ['mist', mist * 0.18, mist * 0.16]]) {
    drawClouds(ink, kind, width, -tall * 0.06, tall * 0.78, gone, near); drawClouds(ink, kind, width, -tall * 0.1, tall * 1.15, gone * 0.45 + 300, far);
  }
  drawClouds(ink, 'mist', width, height * 0.25, height * 0.9, 900 - gone * 0.8, mist * 0.2);
  // Under what is written on the sky itself, so that a white cloud does not hide it.
  fillGlow(ink, size, 150, 95, 330, '6,14,34', 0.3 * Math.max(thin, thick, mist));
  drawRain(ink, size, look, time); drawSnow(ink, size, look, time, gone); drawLightning(ink, size, look, time);
  ink.globalAlpha = 1;
}
