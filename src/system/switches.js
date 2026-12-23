/* Wi-Fi, Bluetooth and brightness, on the first tab. Only what the computer has is shown. */

Object.assign(P, { wifi: '<path d="M3.500 9.500a12.500 12.500 0 0 1 17 0M6.500 13a8 8 0 0 1 11 0M9.500 16.300a3.700 3.700 0 0 1 5 0M12 19.500h.01"/>', bright: P.sun });
/* { wifi, bluetooth, network, remote } from radios.rs: true, false, or null without it */
let radios = null;
/* [{ id, name, percent }] from brightness/mod.rs: only the screens that take orders */
let screens = [];
/* the radio changing now, and the one whose turning off waits for a yes */
let switching = '', confirming = '';

async function readRadios() { radios = await invoke('radios') ?? null; draw() }
/* Wi-Fi takes a few seconds to find its network after being turned on */
const CONNECTS_WITHIN_MS = [3000, 8000];
const readNetworkSoon = () => CONNECTS_WITHIN_MS.forEach(wait => setTimeout(() => { if (S.exp === 'hub' && S.tab === 'now') readRadios() }, wait));
TAB_SHOWN.now = shown => { confirming = ''; if (shown) { readRadios(); invoke('read_brightness') } };
listen('brightness', found => { screens = found; draw() });

/* what the user would lose with it off, or nothing */
const POINTING = ['mouse', 'keyboard'];
function lostWithout(radio) {
  if (radio === 'wifi') return radios.remote ? tr('radio.lose_remote') : '';
  const used = (sys?.bluetooth ?? []).filter(({ kind }) => POINTING.includes(kind)).map(({ name }) => esc(name));
  return used.length ? tr('radio.lose_devices', { names: used.join(', ') }) : '';
}
async function switchRadio(radio, on) {
  switching = radio; confirming = ''; draw();
  if (radio === 'wifi') turnedOffAt = on ? 0 : Date.now();
  if (!await invoke('switch_radio', { name: radio, on })) flash('failed', 5000, { text: tr('radio.refused') });
  switching = '';
  readRadios();
  if (radio === 'wifi' && on) readNetworkSoon();
}
const RADIO_LOOKS = { wifi: ['wifi', 'Wi-Fi'], bluetooth: ['bt', 'Bluetooth'] };
const radioState = radio => {
  if (switching === radio) return tr('radio.changing');
  if (!radios[radio]) return tr('radio.off');
  return radio === 'wifi' && radios.network ? esc(radios.network) : tr('radio.on');
};
const radioButton = radio => {
  const [symbol, name] = RADIO_LOOKS[radio], on = radios[radio];
  return `<button data-do="radio:${radio}" title="${radioState(radio)}" aria-pressed="${on}"${switching === radio ? ' disabled' : ''}>${I(symbol)}<span class="g"><b>${name}</b><small>${radioState(radio)}</small></span></button>`;
};
const confirmRow = () => `<div class="row confirming"><span class="g wrap">${lostWithout(confirming)}</span><button class="p fix" data-do="radiokeep">${tr('check.cancel')}</button><button class="p a fix" data-do="radiooff">${tr('radio.turn_off')}</button></div>`;
const radioButtons = () => {
  const found = Object.keys(RADIO_LOOKS).filter(radio => radios?.[radio] != null);
  return found.length ? `<div class="switches">${found.map(radioButton).join('')}</div>` : '';
};
/* its number in the list is what the slider keeps: an id has characters HTML and data-t give a meaning to */
const screenName = ({ id, name }) => esc(name) || tr(id === 'built-in' ? 'radio.own_screen' : 'device.monitor');
const lightSlider = (screen, at) => `<input type="range" min="0" max="100" data-in="light" data-name="${at}" aria-label="${tr('radio.brightness')}: ${screenName(screen)}">`;
const lightRow = (screen, at) => `<div class="row" title="${screenName(screen)}">${I('bright')}${screens.length > 1 ? `<span class="who">${screenName(screen)}</span>` : ''}${lightSlider(screen, at)}<span class="lvl num">${T('light:' + at)}</span></div>`;
const lightRows = () => screens.length > 1 ? `<div class="card">${screens.map(lightRow).join('')}</div>` : screens.map(lightRow).join('');
const switchRows = () => (confirming ? confirmRow() : radioButtons()) + lightRows();

ranges.light = slider => screens[slider.dataset.name]?.percent ?? 0;
values.light = at => (screens[at]?.percent ?? 0) + '%';
document.addEventListener('input', e => {
  if (e.target.dataset.in !== 'light') return;
  const screen = screens[e.target.dataset.name];
  if (!screen) return;
  screen.percent = +e.target.value;
  invoke('set_brightness', { id: screen.id, percent: screen.percent }); paint();
});
Object.assign(A, {
  radio(radio) {
    const on = !radios[radio];
    if (!on && lostWithout(radio)) confirming = radio; else switchRadio(radio, on);
  },
  radiooff() { switchRadio(confirming, false) },
  radiokeep() { confirming = '' }
});
