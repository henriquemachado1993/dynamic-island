/* The scripts of the themes with a page made by hand, for the tests of each part. */
const { loadScripts } = require('../load-scripts.js');

const NAMES = ['THEMES', 'GROUNDS', 'themeInUse', 'themeRows', 'firstThemes', 'colorsOn', 'firmness', 'fittedGround', 'asInk', 'paintTheme', 'colorName', 'colorRow', 'groundRow', 'typedHex', 'toHex', 'fromHex', 'toMix', 'fromMix', 'lightOf', 'contrastOf', 'mixed', 'writtenOn'];
function openThemes(saved = {}, { isLight = false } = {}) {
  const paints = {}, heard = {}, told = {}, S = {}, A = {}, ranges = {}, root = { dataset: {} }, windows = { matches: isLight };
  const cfg = { theme: 'dark', follow: false, daytheme: 'light', nighttheme: 'dark', ownground: '#12343b', acc: '#ff8a66', accfrom: 'theme', ...saved };
  root.style = { setProperty: (name, value) => { paints[name] = value }, removeProperty: name => { delete paints[name] } };
  const known = {
    cfg, S, A, ranges, view: null, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), store() {}, draw() {}, paintTone() {}, line: (label, control) => label + control, rng: part => `[${part}]`,
    apply: () => loaded.paintTheme(), listen: (name, hear) => { told[name] = hear }, invoke: async () => null,
    matchMedia: () => Object.assign(windows, { addEventListener: (type, act) => { windows.changed = act } }),
    document: { documentElement: root, addEventListener: (type, act) => { heard[type] = act } }
  };
  const loaded = loadScripts(['color-math.js', 'themes.js', 'accent-color.js', 'theme-picker.js'], known, NAMES);
  loaded.paintTheme();
  return {
    cfg, S, A, ranges, paints, root, ...loaded,
    type: value => heard.input({ target: { dataset: { text: 'color' }, value } }), slide: (part, value) => heard.input({ target: { dataset: { in: part }, value: String(value) } }),
    windowsTurns(isNowLight) { windows.matches = isNowLight; windows.changed() }, windowsPaints: color => told.windows_color(color)
  };
}
module.exports = { openThemes };
