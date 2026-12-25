/* Choosing the theme, in the settings and in the first use. */

const themeSwatch = name => { const { ground, acc } = themeNamed(name), on = colorsOn(ground); return `--cb:${toHex(on.ground)};--ca:${toHex(on.color(fromHex(acc)))};--cf:${toHex(on.ink)}` };
const themeButton = name => `<button class="theme" data-do="theme:${name}" aria-pressed="${themeInUse() === name}"><i class="theme-look${name === OWN_THEME ? ' any' : ''}"${name === OWN_THEME ? '' : ` style="${themeSwatch(name)}"`}></i>${themeName(name)}</button>`;
/* with Windows leading, what is picked is for the side in use, and the other is said */
const followHint = () => cfg.follow ? tr('theme.follow_both', { day: themeName(cfg.daytheme), night: themeName(cfg.nighttheme) }) : tr('theme.follow_hint');
const windowsRow = () => `<div class="row"><span class="g">${tr('theme.follow')}<small class="wrap">${followHint()}</small></span><button class="tog" role="switch" aria-checked="${cfg.follow}" data-do="themefollow" aria-label="${tr('theme.follow')}"></button></div>`;
const themesOffered = names => `<div class="themes">${names.map(themeButton).join('')}</div>`;
const sideHint = () => cfg.follow ? `<div class="hint">${tr(lightWindows.matches ? 'theme.for_day' : 'theme.for_night')}</div>` : '';
const themeRows = () => `<div class="card theme-card">${windowsRow()}${themesOffered([...Object.keys(THEMES), OWN_THEME])}${sideHint()}</div>` + (themeInUse() === OWN_THEME ? groundRow() : '');
/* in the first use there is room for the two that everybody knows */
const firstThemes = () => `<div class="card theme-card">${windowsRow()}${cfg.follow ? '' : themesOffered(['dark', 'light', 'midnight'])}</div>`;

Object.assign(A, {
  theme(name) { cfg[themeKey()] = name; cfg.accfrom = 'theme'; S.mixing = ''; apply() },
  themefollow() { cfg.follow = !cfg.follow; S.mixing = ''; apply() }
});
