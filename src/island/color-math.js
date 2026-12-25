/* Colours as three numbers from 0 to 1: how light they are, what reads on what, and how far one has to move to read. */

const linear = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const lightOf = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
/* from 1, the same colour, to 21, black on white */
function contrastOf(one, other) {
  const [darker, lighter] = [lightOf(one), lightOf(other)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}
const fromHex = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const toHex = color => '#' + color.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const mixed = (from, to, share) => from.map((v, at) => v + (to[at] - v) * share);
/* what was typed as a whole code, or null while it is not one yet */
function typedHex(text) {
  const digits = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(digits)) return '#' + digits;
  return /^[0-9a-f]{3}$/.test(digits) ? '#' + [...digits].map(d => d + d).join('') : null;
}
function toMix([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: h * 60, vivid: d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, light: l * 100 };
}
function fromMix({ hue, vivid, light }) {
  const l = light / 100, reach = vivid / 100 * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => { const k = (n + hue / 30) % 12; return l - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)) });
}

/* one step lighter, or one step darker and as vivid: only taking light away would turn coral into brown */
const LIGHTER_STEP = 0.12, DARKER_STEP = 0.93, MOST_STEPS = 60;
const lighter = color => color.map(v => v + (1 - v) * LIGHTER_STEP);
const darker = color => { const mix = toMix(color); return fromMix({ ...mix, light: mix.light * DARKER_STEP }) };
/* moved only as far as it needs to be told from `ground` */
function readableOn(color, ground, least, move) {
  for (let i = 0; i < MOST_STEPS && contrastOf(color, ground) < least; i++) color = move(color);
  return color;
}
