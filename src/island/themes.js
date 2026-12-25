/* The colours of the whole island. A theme is only two, its ground and its colour: what is written, the cards and the
   warnings come from them, so that they read on any ground. style.css says what each one paints. */

const THEMES = {
  dark: { ground: '#000000', acc: '#ff8a66' }, light: { ground: '#ffffff', acc: '#ff8a66' },
  graphite: { ground: '#232427', acc: '#ffd166' }, midnight: { ground: '#0b1730', acc: '#7cb4ff' },
  forest: { ground: '#0c2118', acc: '#7fd6a4' }, wine: { ground: '#2a0e1b', acc: '#ff9db8' },
  mist: { ground: '#e4ebf2', acc: '#1f6fd6' }, lilac: { ground: '#ece6f8', acc: '#7446c9' }
};
const OWN_THEME = 'own', OWN_THEME_COLOR = '#f2b84b';
const WHITE = [1, 1, 1], NEARLY_BLACK = fromHex('#17181b'), ON_COLOR = '#1a0f0a';
/* how much each thing has to stand out: a colour with something written on it needs less on a light ground, because the
   letters are what is read */
const GROUND_LEAST = 9, TEXT_LEAST = 4.5, COLOR_LEAST_ON_DARK = 5, COLOR_LEAST_ON_LIGHT = 1.9, TOO_LIGHT_FOR_WHITE = 0.5;
/* the strength of the cards and of the weakest text, as in style.css */
const CARD = 0.08, CARD_ON_CARD = 0.16, WEAKEST_TEXT = 0.5;
/* what tells good from bad, as it starts from on a light ground and on a dark one. The styles already have the ones for
   black, so on a dark ground only what would not read is given. */
const MEANINGS = { good: ['#1f9d4d', '#4ade80'], warn: ['#c77700', '#ffb02e'], bad: ['#d5382c', '#ff5a4d'], cool: ['#1f6fd6', '#5aa9ff'], code: ['#b4532a', '#ffc9a8'], busy: ['#c4552a', '#e0825f'] };
const ON_LIGHT = { '--caution': '#ffe9c2', '--well': '#0000000d', '--danger': 'var(--bad)', '--on-bad': '#fff', '--changed': 'rgb(var(--fg))' };

/* ---------- which one is in use ---------- */
const lightWindows = matchMedia('(prefers-color-scheme: light)');
const themeKey = () => cfg.follow ? (lightWindows.matches ? 'daytheme' : 'nighttheme') : 'theme';
const themeInUse = () => cfg[themeKey()];
const themeNamed = name => name === OWN_THEME ? { ground: cfg.ownground, acc: OWN_THEME_COLOR } : THEMES[name] ?? THEMES.dark;
const themeName = name => tr('theme.' + name);
/* the colour chosen in Windows, once it says it */
let windowsColor = null;
/* 'theme' and 'windows' go along with what they follow, and 'own' stays as it was picked */
const colorChosen = () => cfg.accfrom === 'windows' ? windowsColor ?? cfg.acc : cfg.accfrom === 'own' ? cfg.acc : themeNamed(themeInUse()).acc;

/* ---------- what comes from the two colours ---------- */
const inkFor = ground => contrastOf(WHITE, ground) >= contrastOf(NEARLY_BLACK, ground) ? WHITE : NEARLY_BLACK;
/* halfway between black and white nothing would read well, so a ground goes to one of the sides */
const fittedGround = ground => { const ink = inkFor(ground); return readableOn(ground, ink, GROUND_LEAST, ink === WHITE ? darker : lighter) };
function colorsOn(hex) {
  const ground = fittedGround(fromHex(hex)), ink = inkFor(ground), isDark = ink === WHITE, card = mixed(ground, ink, CARD), deepest = mixed(ground, ink, CARD_ON_CARD);
  return {
    ground, ink, isDark, card, deepest,
    color: color => readableOn(color, ground, isDark ? COLOR_LEAST_ON_DARK : COLOR_LEAST_ON_LIGHT, isDark ? lighter : darker),
    line: color => isDark ? readableOn(color, ground, COLOR_LEAST_ON_DARK, lighter) : readableOn(color, deepest, TEXT_LEAST, darker)
  };
}
/* what is added to the weaker texts */
function firmness({ ink, card }) {
  let firm = 0;
  while (firm < 1 - WEAKEST_TEXT && contrastOf(mixed(card, ink, WEAKEST_TEXT + firm), card) < TEXT_LEAST) firm += 0.02;
  return +firm.toFixed(2);
}
const writtenOn = color => contrastOf(fromHex(ON_COLOR), color) >= contrastOf(WHITE, color) ? ON_COLOR : '#fff';
const groundInUse = () => colorsOn(themeNamed(themeInUse()).ground);
/* a colour that says something, such as the mode of Rick, as it reads on the ground in use */
const asInk = hex => toHex(groundInUse().line(fromHex(hex)));

/* ---------- on the page ---------- */
function meaningsOn(on) {
  const meanings = Object.entries(MEANINGS).map(([name, [onLight, onDark]]) => {
    const start = on.isDark ? onDark : onLight, read = toHex(readableOn(fromHex(start), on.deepest, TEXT_LEAST, on.isDark ? lighter : darker));
    return ['--' + name, on.isDark && read === start ? null : read];
  });
  return { ...Object.fromEntries(meanings), ...(on.isDark ? Object.fromEntries(Object.keys(ON_LIGHT).map(name => [name, null])) : ON_LIGHT) };
}
function paintTheme() {
  const root = document.documentElement, on = groundInUse(), chosen = fromHex(colorChosen()), color = on.color(chosen);
  cfg.acc = toHex(chosen);
  // The window to draw on a picture is dark in every theme.
  cfg.accdark = toHex(colorsOn(THEMES.dark.ground).color(chosen));
  root.dataset.ground = on.isDark ? 'dark' : 'light';
  const paints = {
    '--bg': toHex(on.ground), '--fg': on.ink.map(v => Math.round(v * 255)).join(' '), '--firm': firmness(on),
    '--acc': toHex(color), '--accink': toHex(on.line(chosen)), '--on': writtenOn(color), '--knob': lightOf(color) > TOO_LIGHT_FOR_WHITE ? ON_COLOR : '#fff',
    ...meaningsOn(on)
  };
  for (const [name, value] of Object.entries(paints)) if (value == null) root.style.removeProperty(name); else root.style.setProperty(name, value);
  paintTone();
}
function repaint() { paintTheme(); store('cfg', cfg); if (view) draw() }

lightWindows.addEventListener('change', () => { if (cfg.follow) repaint() });
function hearWindowsColor(color) {
  if (!color || color === windowsColor) return;
  windowsColor = color;
  if (cfg.accfrom === 'windows') repaint();
}
listen('windows_color', hearWindowsColor);
invoke('windows_color').then(hearWindowsColor);
