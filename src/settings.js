/* What the settings share: quiet hours, which notices are allowed, and going between pages. */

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
const back = (title, parent = '') => `<button class="row back" data-do="sub:${parent}">${I('back')}<b class="g">${title}</b></button>`;

const SUB = {};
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
