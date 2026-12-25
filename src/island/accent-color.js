/* The two colours the user may choose: the one of the island, and the ground of the theme of their own. Each has some ready
   ones, or any other mixed with three sliders or typed as a code. */

const COLORS = [['#ff8a66', 'settings.coral'], ['#ffd166', 'settings.yellow'], ['#6fd3c1', 'settings.turquoise'], ['#ffffff', 'settings.white']];
const GROUNDS = [['#12343b', 'settings.petrol'], ['#2b2140', 'settings.grape'], ['#3a2417', 'settings.coffee'], ['#f3e9dc', 'settings.sand'], ['#dff0e6', 'settings.mint']];

/* what can be mixed: where it is kept, its ready ones, and how it is shown in the end */
const MIXED = {
  color: { ready: COLORS, read: () => cfg.acc, keep(hex) { cfg.acc = hex; cfg.accfrom = 'own' }, shown: hex => groundInUse().color(fromHex(hex)), isReady: () => cfg.accfrom !== 'own' || COLORS.some(([hex]) => hex === cfg.acc) },
  ground: { ready: GROUNDS, read: () => cfg.ownground, keep(hex) { cfg.ownground = hex }, shown: hex => fittedGround(fromHex(hex)), isReady: () => GROUNDS.some(([hex]) => hex === cfg.ownground) }
};
const mixing = () => MIXED[S.mixing] ?? MIXED.color;

/* ---------- mixing ---------- */
/* the numbers as they were left: the code alone forgets the hue of a grey */
let mix = null;
const mixInUse = () => mix ?? toMix(fromHex(mixing().read()));
const mixHex = () => toHex(fromMix(mixInUse()));
/* moved to be readable, so what is seen is not what was mixed */
const wasMoved = () => toHex(mixing().shown(mixHex())) !== mixHex();
/* named apart from the other sliders of the island: `light` is the brightness of a screen */
const MIX_SLIDERS = { mixhue: 'hue', mixvivid: 'vivid', mixlight: 'light' };
for (const [slider, part] of Object.entries(MIX_SLIDERS)) ranges[slider] = () => mixInUse()[part];

function useMix(changed) {
  mix = changed;
  mixing().keep(mixHex());
  paintTheme(); store('cfg', cfg); showMix();
}
function moveMix(part, value) {
  const from = mixInUse(), grey = part === 'hue' && (from.vivid < 5 || from.light > 95 || from.light < 5);
  // White, black and grey have no hue to change: start from a colour that shows it. A ground stays as dark or light as it was.
  const start = S.mixing === 'ground' ? { vivid: 50, light: from.light > 50 ? 90 : 14 } : { vivid: 90, light: 70 };
  useMix({ ...from, ...(grey && start), [part]: value });
}
/* while a slider is held or the code is typed the page is not drawn again, so what depends on the colour is */
function showMix() {
  const mixer = view?.querySelector('.mixer'), code = mixer?.querySelector('[data-text=color]');
  if (!mixer) return;
  mixer.style.cssText = mixStyle();
  mixer.querySelector('.hint').hidden = !wasMoved();
  if (document.activeElement !== code) code.value = mixHex();
  view.querySelectorAll(`.sw[data-of=${S.mixing}]`).forEach(swatch => swatch.setAttribute('aria-pressed', isPicked(S.mixing, swatch.dataset.do.split(':')[1] ?? '')));
  paint();
}

/* ---------- in the settings ---------- */
/* `value` is a code, what the colour follows, or the name of what is mixed */
function isPicked(what, value) {
  if (value === what) return !MIXED[what].isReady();
  if (what === 'color' && cfg.accfrom !== 'own') return value === cfg.accfrom;
  return value === MIXED[what].read();
}
const mixStyle = () => { const { hue, vivid } = mixInUse(); return `--hue:${Math.round(hue)};--vivid:${Math.round(vivid)}%` };
const swatch = (what, act, name, look, more = '') => `<button class="sw${look}" data-of="${what}" data-do="${act}" aria-pressed="${isPicked(what, act.split(':')[1])}" aria-label="${tr(name)}" data-tip="${tr(name)}"${more}></button>`;
const readySwatches = what => MIXED[what].ready.map(([hex, name]) => swatch(what, `${what}:${hex}`, name, '', ` style="--k:${hex}"`)).join('');
const anySwatch = (what, name) => swatch(what, 'mix:' + what, name, ' any', ` aria-expanded="${S.mixing === what}"`);
const mixSlider = (part, max) => { const name = tr('settings.color_' + part); return `<div class="r"><span>${name}</span>${rng('mix' + part, name, max)}</div>` };
const mixer = () => `<div class="card mixer" style="${mixStyle()}">${mixSlider('hue', 359)}${mixSlider('vivid', 100)}${mixSlider('light', 100)}
  <div class="r"><span>${tr('settings.color_code')}</span><input class="field" data-text="color" value="${mixHex()}" maxlength="7" autocomplete="off" spellcheck="false" aria-label="${tr('settings.color_code')}"></div>
  <div class="hint"${wasMoved() ? '' : ' hidden'}>${tr('settings.color_moved')}</div></div>`;
const followed = (from, hex, name) => hex ? swatch('color', 'colorfrom:' + from, name, ' followed ' + from, ` style="--k:${hex}"`) : '';
const colorName = () => tr(cfg.accfrom === 'own' ? COLORS.find(([hex]) => hex === cfg.acc)?.[1] ?? 'settings.own_color' : 'settings.color_' + cfg.accfrom);
const colorRow = () => line(`${tr('settings.color')}<small class="wrap">${colorName()}</small>`, `<div class="seg">${followed('theme', themeNamed(themeInUse()).acc, 'settings.color_theme')}${followed('windows', windowsColor, 'settings.color_windows')}${readySwatches('color')}${anySwatch('color', 'settings.own_color')}</div>`)
  + (S.mixing === 'color' ? mixer() : '');
const groundRow = () => line(tr('settings.ground'), `<div class="seg">${readySwatches('ground')}${anySwatch('ground', 'settings.own_ground')}</div>`) + (S.mixing === 'ground' ? mixer() : '');

const pick = (what, hex) => { mix = null; MIXED[what].keep(hex); apply() };
Object.assign(A, {
  color(hex) { pick('color', hex) },
  ground(hex) { pick('ground', hex) },
  colorfrom(from) { mix = null; cfg.accfrom = from; if (S.mixing === 'color') S.mixing = ''; apply() },
  mix(what) { mix = null; S.mixing = S.mixing === what ? '' : what }
});
document.addEventListener('input', e => {
  const { in: slider, text } = e.target.dataset;
  if (MIX_SLIDERS[slider]) moveMix(MIX_SLIDERS[slider], +e.target.value);
  else if (text === 'color') { const hex = typedHex(e.target.value); if (hex) useMix(toMix(fromHex(hex))) }
});
