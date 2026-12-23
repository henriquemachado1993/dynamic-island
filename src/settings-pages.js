/* The settings, in five short categories. What a row does stays with the part it belongs to. */

const COLORS = [['#ff8a66', 'settings.coral'], ['#ffd166', 'settings.yellow'], ['#6fd3c1', 'settings.turquoise'], ['#ffffff', 'settings.white']];
const hintLine = text => `<div class="hint">${text}</div>`;
const intoRow = (page, symbol, title, summary) => `<button class="row into" data-do="sub:${page}">${I(symbol)}<span class="g">${title}<small>${summary}</small></span>${I('more')}</button>`;

/* ---------- appearance ---------- */
const colorName = () => tr(COLORS.find(([color]) => color === cfg.acc)?.[1] ?? 'settings.coral');
const lookSummary = () => [tr(isNotch() ? 'settings.notch' : 'settings.pill'), spotName(cfg.pos, cfg.side), colorName()].join(' · ');
SUB.look = () => back(tr('settings.look')) + shapeRow() + placeRow()
  + line(tr('settings.monitor'), seg('mon', [['main', tr('settings.main_monitor')], ['mouse', tr('settings.mouse_monitor')]]))
  + line(tr('settings.size'), seg('size', [['.9', tr('settings.small')], ['1', tr('settings.medium')], ['1.15', tr('settings.large')]]))
  + line(tr('settings.color'), seg('acc', COLORS.map(([color, name]) => [color, tr(name)])))
  + toggle(tr('settings.cover_color'), cfg.cover, 'cover')
  + `<div class="group-title">${tr('settings.animation')}</div>` + motionRow();

/* ---------- general ---------- */
const generalSummary = () => [tr('language.name'), cfg.keys ? esc(cfg.keys.label) : tr('keys.off')].join(' · ');
const quitRow = () => S.quitting
  ? `<div class="row"><span class="g wrap">${tr('settings.quit_ask')}<small class="wrap">${tr('settings.quit_hint')}</small></span><button class="p fix" data-do="keeprunning">${tr('check.cancel')}</button><button class="p a fix" data-do="quit">${tr('settings.quit_now')}</button></div>`
  : `<button class="row" data-do="askquit"><span class="g">${tr('settings.quit')}</span></button>`;
SUB.general = () => back(tr('settings.general')) + languageRow() + shortcutRow()
  + toggle(tr('settings.autostart'), auto, 'auto') + toggle(tr('settings.collapse'), cfg.hide, 'hide')
  + checkupRow() + updateRows() + quitRow() + versionRow();

/* ---------- the first page ---------- */
const tabsSummary = () => `${tr('settings.tabs_summary', { n: orderedTabs().length })} · ${tr(codes() ? 'use.coder' : 'use.general')}`;
/* what needs the user does not wait inside a category */
function checkupAlert() {
  const missing = findings ? checks().filter(toSolve).length : 0;
  return missing ? `<button class="row into alert" data-do="checkup"><span class="warned">${I('alert')}</span><span class="g">${tr('check.title')}<small class="warned">${checkSummary()}</small></span>${I('more')}</button>` : '';
}
const settingsHome = () => checkupAlert() + updateAlert()
  + intoRow('look', 'eye', tr('settings.look'), lookSummary())
  + intoRow('notices', 'bell', tr('settings.notices'), noticeSummary())
  + intoRow('tabs', 'grid', tr('settings.tabs'), tabsSummary())
  + intoRow('games', 'gamepad', tr('game.title'), gamesSummary())
  + intoRow('general', 'gear', tr('settings.general'), generalSummary());
H.set = () => SUB[S.sub]?.() ?? settingsHome();

TAB_SHOWN.set = () => { S.quitting = false };
Object.assign(A, {
  askquit() { S.quitting = true },
  keeprunning() { S.quitting = false }
});
