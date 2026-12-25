/* The island's colour: four ready ones, or any other mixed with three sliders or typed as a code. */

const COLORS = [['#ff8a66', 'settings.coral'], ['#ffd166', 'settings.yellow'], ['#6fd3c1', 'settings.turquoise'], ['#ffffff', 'settings.white']];
/* what reads on the black island, and from where a white knob would be lost on the colour */
const READABLE_LIGHT = 0.2, TOO_LIGHT_FOR_WHITE = 0.5;
const DARK_KNOB = '#1a0f0a', LIGHT_KNOB = '#fff';

/* ---------- colours as three numbers from 0 to 1 ---------- */
const linear = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const lightOf = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
function lifted(color) {
  for (let i = 0; i < 20 && lightOf(color) < READABLE_LIGHT; i++) color = color.map(v => v + (1 - v) * 0.12);
  return color;
}
const fromHex = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const toHex = color => '#' + color.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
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

/* ---------- in use ---------- */
function paintAccent() {
  const { style } = document.documentElement;
  style.setProperty('--acc', cfg.acc);
  style.setProperty('--knob', lightOf(fromHex(cfg.acc)) > TOO_LIGHT_FOR_WHITE ? DARK_KNOB : LIGHT_KNOB);
  paintTone();
}
const readyColor = () => COLORS.find(([color]) => color === cfg.acc);
const colorName = () => tr(readyColor()?.[1] ?? 'settings.own_color');

/* ---------- in the settings ---------- */
/* as it was mixed, before being lifted to be readable */
let mix = null;
const mixInUse = () => mix ?? toMix(fromHex(cfg.acc));
const mixHex = () => toHex(fromMix(mixInUse()));
const wasLifted = () => mixHex() !== cfg.acc;
/* named apart from the other sliders of the island: `light` is the brightness of a screen */
const MIX_SLIDERS = { mixhue: 'hue', mixvivid: 'vivid', mixlight: 'light' };
for (const [slider, part] of Object.entries(MIX_SLIDERS)) ranges[slider] = () => mixInUse()[part];

function useMix(mixed) {
  mix = mixed;
  cfg.acc = toHex(lifted(fromMix(mix)));
  store('cfg', cfg); paintAccent(); showMix();
}
function moveMix(part, value) {
  const from = mixInUse(), grey = part === 'hue' && (from.vivid < 5 || from.light > 95 || from.light < 5);
  // White, black and grey have no hue to change: start from a colour that shows it.
  useMix({ ...from, ...(grey && { vivid: 90, light: 70 }), [part]: value });
}
/* while a slider is held or the code is typed the page is not drawn again, so what depends on the colour is */
function showMix() {
  const mixer = view?.querySelector('.mixer'), code = mixer?.querySelector('[data-text=color]');
  if (!mixer) return;
  mixer.style.cssText = mixStyle();
  mixer.querySelector('.hint').hidden = !wasLifted();
  if (document.activeElement !== code) code.value = mixHex();
  view.querySelectorAll('.sw').forEach(swatch => swatch.setAttribute('aria-pressed', swatch.dataset.do === 'mixcolor' ? !readyColor() : swatch.dataset.do === 'color:' + cfg.acc));
  paint();
}
const mixStyle = () => { const { hue, vivid } = mixInUse(); return `--hue:${Math.round(hue)};--vivid:${Math.round(vivid)}%` };
const swatch = (act, label, on, look, more = '') => `<button class="sw${look}" data-do="${act}" aria-pressed="${on}" aria-label="${label}" data-tip="${label}"${more}></button>`;
const mixSlider = (part, max) => { const name = tr('settings.color_' + part); return `<div class="r"><span>${name}</span>${rng('mix' + part, name, max)}</div>` };
const mixer = () => `<div class="card mixer" style="${mixStyle()}">${mixSlider('hue', 359)}${mixSlider('vivid', 100)}${mixSlider('light', 100)}
  <div class="r"><span>${tr('settings.color_code')}</span><input class="field" data-text="color" value="${mixHex()}" maxlength="7" autocomplete="off" spellcheck="false" aria-label="${tr('settings.color_code')}"></div>
  <div class="hint"${wasLifted() ? '' : ' hidden'}>${tr('settings.color_lifted')}</div></div>`;
const colorRow = () => line(tr('settings.color'), `<div class="seg">${COLORS.map(([color, name]) => swatch('color:' + color, tr(name), cfg.acc === color, '', ` style="--k:${color}"`)).join('')}${swatch('mixcolor', tr('settings.own_color'), !readyColor(), ' any', ` aria-expanded="${!!S.mixing}"`)}</div>`)
  + (S.mixing ? mixer() : '');
Object.assign(A, {
  color(color) { mix = null; cfg.acc = color; apply() },
  mixcolor() { S.mixing = !S.mixing }
});
document.addEventListener('input', e => {
  const { in: slider, text } = e.target.dataset;
  if (MIX_SLIDERS[slider]) moveMix(MIX_SLIDERS[slider], +e.target.value);
  else if (text === 'color') { const hex = typedHex(e.target.value); if (hex) useMix(toMix(fromHex(hex))) }
});
