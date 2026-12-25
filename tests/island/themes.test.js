const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sourceFiles, readSource } = require('../load-scripts.js');
const { openThemes } = require('./open-themes.js');

const LIGHT_NAMES = ['light', 'mist', 'lilac'];

test('whoever already used the island sees the same colours as before', () => {
  const { paints } = openThemes({ acc: '#6fd3c1', accfrom: 'own' });
  const { '--knob': knob, ...rest } = paints;
  assert.deepEqual(rest, { '--bg': '#000000', '--fg': '255 255 255', '--firm': 0, '--acc': '#6fd3c1', '--accink': '#6fd3c1', '--on': '#1a0f0a' });
  assert.match(readSource('app.js'), /accfrom: load\('cfg', \{\}\)\.acc \? 'own' : 'theme'/);
});

test('everything written reads on every theme, on every ready ground and on any other', () => {
  const { THEMES, GROUNDS, colorsOn, firmness, fromHex, contrastOf, mixed } = openThemes();
  const accents = [...Object.values(THEMES).map(({ acc }) => acc), '#ffffff', '#000000', '#808080', '#0000ff', '#ffff00'];
  const grounds = [...Object.values(THEMES).map(({ ground }) => ground), ...GROUNDS.map(([hex]) => hex), '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#777777'];
  for (const hex of grounds) {
    const on = colorsOn(hex), { ink, card, ground } = on;
    assert.ok(contrastOf(ink, card) >= 7, `text on ${hex}`);
    assert.ok(contrastOf(mixed(card, ink, 0.5 + firmness(on)), card) >= 4.5, `weak text on ${hex}`);
    for (const acc of accents) {
      assert.ok(contrastOf(on.line(fromHex(acc)), on.isDark ? ground : card) >= 4.5, `${acc} on ${hex}`);
      assert.ok(contrastOf(on.color(fromHex(acc)), ground) >= 1.9, `button ${acc} on ${hex}`);
    }
  }
});

test('what is written on the colour of the user reads on it', () => {
  for (const theme of Object.keys(openThemes().THEMES)) {
    const { paints, contrastOf, fromHex } = openThemes({ theme });
    assert.ok(contrastOf(fromHex(paints['--on'] === '#fff' ? '#ffffff' : paints['--on']), fromHex(paints['--acc'])) >= 4.5, theme);
  }
});

test('on a light ground good and bad get darker, and going back to a dark one undoes it', () => {
  const { A, paints, root } = openThemes();
  for (const theme of LIGHT_NAMES) { A.theme(theme); assert.equal(root.dataset.ground, 'light'); assert.ok(paints['--good'] && paints['--bad'], theme) }
  A.theme('midnight');
  assert.equal(root.dataset.ground, 'dark');
  assert.deepEqual([paints['--good'], paints['--caution']], [undefined, undefined]);
});

test('red still reads on a dark ground that is not black, and black keeps the one of the styles', () => {
  const { A, paints, colorsOn, contrastOf, fromHex } = openThemes({ ownground: '#3a2417' });
  assert.equal(paints['--bad'], undefined);
  A.theme('own');
  assert.ok(contrastOf(fromHex(paints['--bad']), colorsOn('#3a2417').deepest) >= 4.5);
});

test('a theme brings its own colour, and one picked after it stays', () => {
  const { A, cfg, paints } = openThemes({ acc: '#6fd3c1', accfrom: 'own' });
  A.theme('mist');
  assert.equal(cfg.acc, '#1f6fd6');
  A.color('#ff8a66');
  assert.equal(paints['--acc'], '#ff8a66');
  A.colorfrom('theme');
  assert.equal(cfg.acc, '#1f6fd6');
});

test('following Windows, each of its modes has a theme, and the one picked is for the mode in use', () => {
  const { A, cfg, themeInUse, windowsTurns, paints } = openThemes({ theme: 'wine' }, { isLight: true });
  assert.equal(themeInUse(), 'wine');
  A.themefollow();
  assert.equal(themeInUse(), 'light');
  A.theme('mist');
  windowsTurns(false);
  assert.deepEqual([themeInUse(), paints['--bg']], ['dark', '#000000']);
  A.theme('forest'); windowsTurns(true);
  assert.deepEqual([themeInUse(), cfg.nighttheme], ['mist', 'forest']);
  A.themefollow();
  assert.equal(themeInUse(), 'wine');
});

test('the ground of the user is mixed apart from the colour, and one halfway goes to a side', () => {
  const { A, cfg, type, paints, themeRows, colorRow, contrastOf, fromHex } = openThemes();
  assert.doesNotMatch(themeRows(), /mix:ground/);
  A.theme('own'); A.mix('ground'); type('#808080');
  assert.deepEqual([cfg.ownground, cfg.acc], ['#808080', '#f2b84b']);
  assert.ok(contrastOf(fromHex(paints['--bg']), paints['--fg'].split(' ').map(v => v / 255)) >= 9);
  assert.match(themeRows(), /class="hint">settings\.color_moved/);
  assert.doesNotMatch(colorRow(), /class="card mixer"/);
});

test('the window to draw on a picture stays dark, so it gets a colour that reads there', () => {
  const { cfg, contrastOf, fromHex } = openThemes({ theme: 'lilac' });
  assert.ok(contrastOf(fromHex(cfg.accdark), [0, 0, 0]) >= 4.9);
  assert.match(readSource('mark.js'), /cfg\.accdark/);
});

/* what stands on a colour that no theme changes */
const FIXED = /\.count,|\.levels \.|\.p\.stop|\[data-tone=|remindurgent|\.ext\{|\.sw\.windows/;
test('no style writes in white by itself, or it would not be seen on a light theme', () => {
  const styles = sourceFiles.filter(file => file.endsWith('.css') && !file.startsWith('capture/') && !file.endsWith('button-tips.css'));
  for (const file of styles) for (const [rule, name] of readSource(file).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{[^{}]*\}/g)) {
    if (!FIXED.test(rule)) assert.doesNotMatch(rule, /(?:^|[;{ ])(?:color|--ink):#fff|#ffffff[0-9a-f]{2}/, `${file}: ${name.trim()}`);
  }
});

test('a button in the colour of a cover has letters that read on it', () => {
  const { colorsOn, writtenOn, contrastOf, fromHex } = openThemes({ theme: 'light' }), on = colorsOn('#ffffff');
  for (const cover of [[0.05, 0.1, 0.5], [1, 0.9, 0.2], [0.5, 0.5, 0.5]]) {
    const fill = on.color(cover), letters = writtenOn(fill);
    assert.ok(contrastOf(letters === '#fff' ? [1, 1, 1] : fromHex(letters), fill) >= 4.5);
  }
  assert.match(readSource('style.css'), /\.music\{[^}]*--on:var\(--art-on\)/);
  assert.match(readSource('music.js'), /'--art-on', writtenOn\(fill\)/);
});
