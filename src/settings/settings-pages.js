/* The settings, in eight short categories. What a row does stays with the part it belongs to. */

const hintLine = text => `<div class="hint">${text}</div>`;
const intoRow = (page, symbol, title, summary, mark = '') => `<button class="row into" data-do="sub:${page}">${I(symbol)}<span class="g">${title}<small>${summary}</small></span>${mark}${I('more')}</button>`;

/* ---------- appearance ---------- */
const lookSummary = () => [tr(isNotch() ? 'settings.notch' : 'settings.pill'), spotName(cfg.pos, cfg.side), themeName(themeInUse())].join(' · ');
SUB.look = () => back(tr('settings.look')) + themeRows() + colorRow() + toggle(tr('settings.cover_color'), cfg.cover, 'cover') + shapeRow() + placeRow()
  + line(tr('settings.monitor'), seg('mon', [['main', tr('settings.main_monitor')], ['mouse', tr('settings.mouse_monitor')]]))
  + line(tr('settings.size'), seg('size', [['.9', tr('settings.small')], ['1', tr('settings.medium')], ['1.15', tr('settings.large')]]))
  + `<div class="group-title">${tr('settings.animation')}</div>` + motionRow();

/* ---------- general ---------- */
const generalSummary = () => tr('language.name');
const quitRow = () => S.quitting
  ? `<div class="row"><span class="g wrap">${tr('settings.quit_ask')}<small class="wrap">${tr('settings.quit_hint')}</small></span><button class="p fix" data-do="keeprunning">${tr('check.cancel')}</button><button class="p a fix" data-do="quit">${tr('settings.quit_now')}</button></div>`
  : `<button class="row bad" data-do="askquit">${I('poweron')}<span class="g">${tr('settings.quit')}</span></button>`;
const groupOf = (title, rows) => (title && `<div class="group-title">${title}</div>`) + `<div class="card">${rows}</div>`;
SUB.general = () => back(tr('settings.general'))
  + groupOf('', languageRow() + toggle(tr('settings.autostart'), auto, 'auto') + toggle(tr('settings.collapse'), cfg.hide, 'hide'))
  + groupOf(tr('settings.version', { version: esc(appVersion) }), updateRows() + versionRow()) + updateHint()
  + groupOf(tr('settings.help'), checkupRow() + welcomeAgainRow() + logRow()) + quitRow();

/* ---------- the first page ---------- */
const tabsSummary = () => `${tr('settings.tabs_summary', { n: orderedTabs().length })} · ${tr(codes() ? 'use.coder' : 'use.general')}`;
/* what needs the user does not wait inside a category */
function checkupAlert() {
  const missing = findings ? checks().filter(toSolve).length : 0;
  return missing ? `<button class="row into alert" data-do="checkup"><span class="warned">${I('alert')}</span><span class="g">${tr('check.title')}<small class="warned">${checkSummary()}</small></span>${I('more')}</button>` : '';
}
const settingsHome = () => checkupAlert() + updateAlert()
  + intoRow('rick', 'rick', 'Rick', rickSummary())
  + intoRow('look', 'eye', tr('settings.look'), lookSummary())
  + intoRow('notices', 'bell', tr('settings.notices'), noticeSummary())
  + intoRow('tabs', 'grid', tr('settings.tabs'), tabsSummary())
  + intoRow('games', 'gamepad', tr('game.title'), gamesSummary())
  + intoRow('capture', 'shot', tr('capture.title'), captureSummary())
  + intoRow('keys', 'keyboard', tr('keys.title'), shortcutsSummary())
  + intoRow('general', 'gear', tr('settings.general'), generalSummary(), newsDot());
H.set = () => SUB[S.sub]?.() ?? settingsHome();

TAB_SHOWN.set = () => { S.quitting = false };
Object.assign(A, {
  askquit() { S.quitting = true },
  keeprunning() { S.quitting = false }
});
