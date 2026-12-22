/* Settings: look, which notices appear, and quiet hours. */

/* the name of each comes from the text 'notice.<key>' */
const NOTICES = ['vol', 'output', 'caps', 'charge', 'battery', 'bt', 'plugged', 'unplugged', 'padlow', 'fulldrive', 'internet', 'restart', 'downloaded', 'limit', 'message', 'ask', 'attention', 'agentdone', 'review', 'cifailed', 'mention', 'rain', 'tdone', 'remind'];
/* quiet hours hold back what arrives by itself; timers, reminders, a dying battery and your own actions still show */
const QUIETED = new Set(['output', 'charge', 'downloaded', 'limit', 'rain', 'agentdone', 'message', 'review', 'cifailed', 'mention', 'fulldrive', 'internet', 'restart']);
const hour = n => tr('hour', { n: p2(n) });
function quietNow(h = new Date().getHours()) {
  const { on, from, to } = cfg.quiet;
  return on && (from < to ? h >= from && h < to : h >= from || h < to);
}
function allowed(k) { return !cfg.off.includes(k) && !(QUIETED.has(k) && quietNow()) }

const step = (k, l, v) => `<div class="row"><span class="g">${l}</span>${bt(`quiet:${k},-1`, 'minus', tr('settings.hour_earlier'), 'n sm')}<b class="hour">${hour(v)}</b>${bt(`quiet:${k},1`, 'plus', tr('settings.hour_later'), 'n sm')}</div>`;
Object.assign(P, { minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>', up: '<path d="M6 14.500l6-6 6 6"/>', dn: '<path d="M6 9.500l6 6 6-6"/>', back: '<path d="M14.500 6l-6 6 6 6"/>', more: '<path d="M9.500 6l6 6-6 6"/>' });
const back = title => `<button class="row" data-do="sub:">${I('back')}<b class="g">${title}</b></button>`;
const into = (k, title, sub) => `<button class="row" data-do="sub:${k}"><span class="g">${title}</span><small>${sub}</small>${I('more')}</button>`;

const SUB = {
  notices: () => back(tr('settings.notices')) + toggle(tr('settings.quiet'), cfg.quiet.on, 'quieton')
    + (cfg.quiet.on ? step('from', tr('settings.quiet_from'), cfg.quiet.from) + step('to', tr('settings.quiet_to'), cfg.quiet.to) + `<div class="hint">${tr('settings.quiet_hint')}</div>` : '')
    + noticesInUse().map(k => toggle(tr('notice.' + k), !cfg.off.includes(k), 'notice:' + k)).join('')
    + (tabOn('remind') ? toggle(tr('remind.sound'), cfg.remindsound, 'remindsound') : '')
};
const noticeSummary = () => {
  if (cfg.quiet.on) return tr('settings.quiet_summary', { from: hour(cfg.quiet.from), to: hour(cfg.quiet.to) });
  const all = noticesInUse(), on = all.filter(k => !cfg.off.includes(k));
  return on.length < all.length ? tr('settings.some_notices', { n: on.length, total: all.length }) : tr('settings.all_notices');
};
H.set = () => SUB[S.sub]?.() ?? checkupRow() + useRow() + languageRow() + shapeRow() + placeRow() + line(tr('settings.monitor'), seg('mon', [['main', tr('settings.main_monitor')], ['mouse', tr('settings.mouse_monitor')]])) + line(tr('settings.size'), seg('size', [['.9', tr('settings.small')], ['1', tr('settings.medium')], ['1.15', tr('settings.large')]])) + motionRow()
  + line(tr('settings.color'), seg('acc', [['#ff8a66', tr('settings.coral')], ['#ffd166', tr('settings.yellow')], ['#6fd3c1', tr('settings.turquoise')], ['#ffffff', tr('settings.white')]]))
  + shortcutRow()
  + into('notices', tr('settings.notices'), noticeSummary())
  + into('games', tr('game.title'), gamesSummary())
  + into('tabs', tr('settings.tabs'), '')
  + (tabOn('weather') ? toggle(tr('settings.forecast'), cfg.forecast, 'forecast') : '')
  + toggle(tr('settings.cover_color'), cfg.cover, 'cover')
  + toggle(tr('settings.collapse'), cfg.hide, 'hide')
  + toggle(tr('settings.autostart'), auto, 'auto')
  + `<button class="row" data-do="quit"><span class="g">${tr('settings.quit')}</span></button>`;
Object.assign(A, {
  // Each page starts at its top, not where the one before was.
  sub(k) { const pane = view?.querySelector('.pane'); if (pane) pane.scrollTop = 0; S.sub = k },
  notice(k) { cfg.off = cfg.off.includes(k) ? cfg.off.filter(x => x !== k) : [...cfg.off, k]; store('cfg', cfg) },
  quieton() { cfg.quiet.on = !cfg.quiet.on; store('cfg', cfg) },
  quiet(a) {
    const [k, n] = a.split(',');
    const jump = v => (v + +n + 24) % 24;
    cfg.quiet[k] = jump(cfg.quiet[k]);
    // The same hour twice would mean the whole day.
    if (cfg.quiet.from === cfg.quiet.to) cfg.quiet[k] = jump(cfg.quiet[k]);
    store('cfg', cfg);
  },
  cover() { cfg.cover = !cfg.cover; store('cfg', cfg); paintTone() }
});
