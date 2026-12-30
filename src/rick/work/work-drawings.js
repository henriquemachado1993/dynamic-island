/* What Rick holds while an agent works or a song plays, as pieces of SVG over and behind his ball. Places are in points, of
   54 across, from the middle of the ball. `edge` is how far the island is. */

const inShort = number => +number.toFixed(2);
const OUTLINE = 'stroke="#1a1d26" stroke-opacity=".6" stroke-width=".6"';
const shadowUnder = (x, y, wide) => `<ellipse cx="${x}" cy="${inShort(y)}" rx="${wide}" ry="1.4" fill="#000" opacity=".28"/>`;
/* of the colour of his mode, lighter than the ball to be seen over it */
const handDrawn = ({ x, y, press = 0 }) => `<g transform="translate(${inShort(x)} ${inShort(y)}) scale(${inShort(1 + press * 0.1)} ${inShort(1 - press * 0.12)})"><ellipse rx="3.1" ry="2.8" fill="color-mix(in srgb,${modeTint(modeInUse())} 82%,#fff)" stroke="#1a0808" stroke-opacity=".55" stroke-width=".7"/><ellipse cx="-.8" cy="-1" rx="1.1" ry=".7" fill="#fff" opacity=".55"/></g>`;

/* ---------- a wire to the island ---------- */
const pointOnWire = (wire, part) => [0, 1].map(axis => (1 - part) ** 3 * wire[0][axis] + 3 * (1 - part) ** 2 * part * wire[1][axis] + 3 * (1 - part) * part ** 2 * wire[2][axis] + part ** 3 * wire[3][axis]);
function wireDrawn(wire) {
  const path = `d="M${wire[0]}C${wire[1]} ${wire[2]} ${wire[3]}" fill="none"`, [x, y] = wire[3];
  return `<path ${path} stroke="#fff" stroke-opacity=".35" stroke-width="2.3"/><path ${path} stroke="#20222b" stroke-width="1.5"/><rect x="${inShort(x - 2.2)}" y="${inShort(y - 1.6)}" width="3.2" height="3.2" rx=".8" fill="#4b505e"/>`;
}
/* what goes along it, from 0 at him to 1 at the island */
function lightOnWire(wire, part, color) { const [x, y] = pointOnWire(wire, part).map(inShort); return `<g fill="${color}"><circle cx="${x}" cy="${y}" r="2.6" opacity=".35"/><circle cx="${x}" cy="${y}" r="1.25"/></g>` }
const ASKS_COLOR = '#ffb02e', AGENT_COLOR = 'var(--ink,#e08a68)';

/* ---------- the island is the screen, and he has the keyboard ---------- */
const placeOnKeyboard = ({ column, row }) => [-10.4 + column * 3.47 + (row ? 0 : (3 - column) * 0.18), 14.6 + row * 3.4];
const keyboardWire = edge => [[13.2, 15.6], [edge - 6, 17], [edge - 9, 3.5], [edge, 3.5]];
/* how much a key still shines from a stroke not long ago */
function shineOfKey(strokes, column, row) {
  const recent = [0, 1, 2].map(back => Math.floor(strokes) - back).filter(stroke => { const key = keyOfStroke(Math.max(0, stroke)); return key.column === column && key.row === row });
  return Math.max(0, ...recent.map(stroke => 1 - (strokes - stroke) / 2.2));
}
function keyboardDrawn({ strokes, isBusy, isAsking, time, edge }) {
  const wire = keyboardWire(edge), light = isAsking ? lightOnWire(wire, 1 - time * 1.1 % 1, ASKS_COLOR) : isBusy ? lightOnWire(wire, strokes / 4 % 1, AGENT_COLOR) : '';
  const keys = [0, 1].flatMap(row => Array.from({ length: 7 }, (_, column) => {
    const [x, y] = placeOnKeyboard({ column, row }), shine = isBusy ? shineOfKey(strokes, column, row) : 0, wide = 2.75 + row * 0.12;
    return `<rect x="${inShort(x - wide / 2)}" y="${inShort(y - 1.25 + shine * 0.3)}" width="${wide}" height="2.5" rx=".7" fill="${shine ? `color-mix(in srgb,#ffb454 ${Math.round(shine * 100)}%,#c3cad6)` : '#c3cad6'}"/>`;
  })).join('');
  return `${shadowUnder(0, 21.4, 14)}${wireDrawn(wire)}${light}<path d="M-12.6 12.2H12.6Q13.7 12.2 13.9 13.2L14.9 19.8Q15.1 21.4 13.6 21.4H-13.6Q-15.1 21.4-14.9 19.8L-13.9 13.2Q-13.7 12.2-12.6 12.2Z" fill="#2c303b" stroke="#0a0b10" stroke-width=".6"/><path d="M-12.4 12.9H12.4" stroke="#fff" stroke-opacity=".28" stroke-width=".6"/>${keys}<rect x="-6" y="19.7" width="12" height="1" rx=".5" fill="#c3cad6"/>`;
}

/* ---------- a laptop at his side, turned to him ---------- */
const placeOnLaptop = ({ column, row }) => [9.6 + column * 0.75, 15.1 + row * 0.7];
const corners = (...points) => points.map(point => point.map(inShort).join()).join(' ');
/* `open` from 0, the lid down over the keys, to 1 */
function laptopDrawn({ open, isAsking, time }) {
  const angle = between(180, 76, open) * Math.PI / 180, across = 13 * Math.cos(angle), up = -13 * Math.sin(angle), flicker = 0.17 + 0.04 * Math.sin(time * 5);
  const light = open > 0.3 ? `<polygon points="${corners([20 + across * 0.9, 16.4 + up * 0.9], [20, 16.4], [7, 15], [4, 2])}" fill="${isAsking ? '#ffd27a' : '#d8f0ff'}" opacity="${inShort(flicker * open)}"/>` : '';
  return `${shadowUnder(14.5, 18.4, 9)}${light}<polygon points="7.4,17.6 20.2,17.6 22.8,14.4 10,14.4" fill="#b9c0cb" ${OUTLINE} stroke-linejoin="round"/><polygon points="10.2,16.7 18.7,16.7 20.3,15.2 11.6,15.2" fill="#5b6170"/>`
    + `<polygon points="${corners([20.2, 17.2], [22.8, 14.2], [22.8 + across, 14.2 + up], [20.2 + across, 17.2 + up])}" fill="${isAsking ? '#ffcf70' : '#cfeaff'}" stroke="#dfe3ea" stroke-width="1.1" stroke-linejoin="round"/><path d="M22.9 14.4l${inShort(across)} ${inShort(up)}" stroke="#7d8492" stroke-width=".8" stroke-linecap="round"/>`;
}

/* ---------- small screens of light ---------- */
const HOLOGRAM_COLORS = ['#5fd4ff', '#b99bff', '#5fe39a'], BARS_HIGH = [3, 5, 2.4, 4.4];
const HOLOGRAM_SHOWS = [
  color => `<path d="M-4.8-2.2h5M-4.8 0h8.6M-4.8 2.2h6.4" stroke="${color}" stroke-width="1.2" stroke-linecap="round"/>`,
  (color, time) => BARS_HIGH.map((most, i) => { const high = inShort(most * (0.75 + 0.25 * Math.sin(time * 3 + i))); return `<rect x="${inShort(-4.8 + i * 2.6)}" y="${inShort(2.8 - high)}" width="1.6" height="${high}" rx=".5" fill="${color}"/>` }).join(''),
  color => `<path d="M-4.8 1.8L-2-.6L.4 1L4.6-2.6" fill="none" stroke="${color}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`
];
function hologramDrawn({ x, y, size, number, time, isAsking = false, light = 1 }) {
  const kind = number % HOLOGRAM_COLORS.length, color = isAsking ? ASKS_COLOR : HOLOGRAM_COLORS[kind];
  const shows = isAsking ? `<path d="M0-2.4v2.6M0 2.3v.01" stroke="#ffd27a" stroke-width="1.5" stroke-linecap="round"/>` : HOLOGRAM_SHOWS[kind](color, time);
  return `<g transform="translate(${inShort(x)} ${inShort(y)}) skewY(-5) scale(${inShort(size)})" opacity="${inShort(light)}"><rect x="-6.8" y="-4.6" width="13.6" height="9.2" rx="1.5" fill="#0c1a33" fill-opacity=".86" stroke="${color}" stroke-width=".9"/>${shows}</g>`;
}
function hologramsDrawn({ time, isBusy, isAsking, edge }) {
  if (!isBusy) return hologramDrawn({ x: 1, y: 13.5 + 0.5 * Math.sin(time * 2), size: 1, number: 0, time, isAsking });
  const { x, y, size, number, part } = hologramAt(time, edge), comes = easedBetween(0.62, 0.92, part), wave = (part - 0.6) / 0.25;
  return (comes > 0 ? hologramDrawn({ x: -9 + 6 * comes, y: 13.5, size: 0.6 + 0.4 * comes, number: number + 1, time, light: comes }) : '')
    + (size > 0.06 ? hologramDrawn({ x, y, size, number, time }) : '')
    + (wave > 0 && wave < 1 ? `<circle cx="${edge}" cy="4" r="${inShort(2 + wave * 5.5)}" fill="none" stroke="#5fd4ff" stroke-width=".9" opacity="${inShort(1 - wave)}"/>` : '');
}

/* ---------- a mug with the logo of who does the work ---------- */
/* a white logo asks for a dark mug */
const DARK_MUGS = ['copilot'];
function mugDrawn({ time, isBusy, agent, hands: [, { x: handX, y: handY }] }) {
  const sip = isBusy ? sipAt(time) : 0, x = handX - 6.2, y = handY - 0.4, body = DARK_MUGS.includes(agent) ? '#3a4050' : '#f4f5f8';
  const steam = [0, 1, 2].map(i => { const part = (time * 0.45 + i / 3) % 1; return `<path d="M${inShort(x - 2.4 + i * 2.4)} ${inShort(y - 5.5 - part * 8)}q${inShort(1.6 * Math.sin(time * 2 + i))}-1.6 0-3.2" fill="none" stroke="#fff" stroke-linecap="round" opacity="${inShort(Math.sin(part * Math.PI) * 0.75 * (1 - sip))}"/>` }).join('');
  return `${steam}<g transform="translate(${inShort(x)} ${inShort(y)}) rotate(${inShort(-20 * sip)})"><path d="M4.3-2.6h1.7a2.7 2.7 0 0 1 0 5.4h-1.7" fill="none" stroke="${body}" stroke-width="1.7"/><path d="M-4.8-4.8H4.8V2.6Q4.8 5 2.4 5H-2.4Q-4.8 5-4.8 2.6Z" fill="${body}" ${OUTLINE}/><ellipse cy="-4.7" rx="4.5" ry="1.1" fill="#5a3420"/><image href="brands/${agent}.svg" x="-3" y="-2.9" width="6" height="6"/></g>`;
}

/* ---------- headphones, and the song that comes to them ---------- */
const phonesWire = edge => [[15.8, 5], [16.5, 17], [edge - 5, 15], [edge, 4.5]];
/* they go on the ball, wherever it goes: `placed` is how it stands */
const phonesDrawn = placed => `<g transform="${placed}"><path d="M-16.6-1C-17.6-22 17.6-22 16.6-1" fill="none" stroke="#1a1d26" stroke-width="3.4" stroke-linecap="round"/><path d="M-16.6-1C-17.6-22 17.6-22 16.6-1" fill="none" stroke="#dfe3ea" stroke-width="2.2" stroke-linecap="round"/>${[-1, 1].map(side => `<rect x="${side * 16.2 - 2.7}" y="-5.2" width="5.4" height="11" rx="2.6" fill="#2c303b" stroke="#0a0b10" stroke-width=".6"/><rect x="${side * 17.6 - 1.2}" y="-3" width="2.4" height="6.6" rx="1.2" fill="${modeTint(modeInUse())}"/>`).join('')}</g>`;
const NOTE_PATH = 'M0 0V-6l4.2-1v5.6';
function notesDrawn(time) {
  return [0, 1].map(i => { const part = (time / 2.8 + i / 2) % 1; return `<g transform="translate(${inShort(-17 - part * 5 + Math.sin(part * 9) * 1.5)} ${inShort(-6 - part * 12)}) scale(${inShort(0.6 + part * 0.3)})" opacity="${inShort(upAndDown(0, 0.2, 0.65, 1, part))}" fill="#fff" stroke="#fff"><path d="${NOTE_PATH}" fill="none" stroke-width="1.2"/><circle cx="-1.2" r="1.4" stroke="none"/><circle cx="3" cy="-1.3" r="1.4" stroke="none"/></g>` }).join('');
}

/* ---------- what he has to say ---------- */
const markDrawn = (time, size) => `<g transform="translate(17 -14) scale(${inShort(size * (1 + 0.07 * Math.sin(time * 7)))})"><circle r="5.8" fill="${ASKS_COLOR}" stroke="#0005" stroke-width=".5"/><path d="M0-2.9v3.1M0 2.8v.01" stroke="#1a0f00" stroke-width="1.9" stroke-linecap="round"/></g>`;
const CONFETTI_COLORS = ['#ffc247', '#4ade80', '#7cc4ff', '#ff7ab8'];
function confettiDrawn(part) {
  if (part <= 0 || part >= 1) return '';
  return Array.from({ length: 12 }, (_, i) => { const angle = i * Math.PI / 6 + 0.2, far = 14 + easedBetween(0, 1, part) * (11 + i % 3 * 3); return `<rect x="-1.1" y="-.7" width="2.2" height="1.4" rx=".4" transform="translate(${inShort(Math.cos(angle) * far)} ${inShort(Math.sin(angle) * far + part * part * 5)}) rotate(${Math.round(i * 50 + part * 300)}) scale(${inShort(1.1 - part)})" fill="${CONFETTI_COLORS[i % 4]}"/>` }).join('');
}
