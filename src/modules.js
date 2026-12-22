/* Which parts of the island are in use. A hidden tab also stops what its part looks for by itself. */

const ALWAYS_SHOWN = ['now', 'set'];
/* what someone who does not write code never sees */
const CODER_TABS = ['claude', 'github'];
const tabOn = tab => !cfg.hidden.includes(tab);
const agentsOn = () => tabOn('claude');
const forecastOn = () => cfg.forecast && tabOn('weather');
const chatsOn = () => cfg.chats.on && tabOn('msgs');

/* in the user's order; a tab newer than that order goes last */
const allTabs = () => { const place = ([tab]) => { const i = cfg.tabs.indexOf(tab); return i < 0 ? 99 : i }; return [...TABS].sort((a, b) => place(a) - place(b)) };
const orderedTabs = () => allTabs().filter(([tab]) => tabOn(tab));

/* what each part does when it is switched */
const SWITCHED = { claude: () => switchAgents(), msgs: () => readChats(), weather: () => { weather = null; loadWeather() } };
function showTab(tab, shown) {
  if (ALWAYS_SHOWN.includes(tab) || tabOn(tab) === shown) return;
  cfg.hidden = shown ? cfg.hidden.filter(other => other !== tab) : [...cfg.hidden, tab];
  store('cfg', cfg);
  SWITCHED[tab]?.();
}

/* a notice from a part not in use has nothing to announce */
const NOTICE_TAB = { limit: 'claude', ask: 'claude', attention: 'claude', agentdone: 'claude', review: 'github', cifailed: 'github', mention: 'github', message: 'msgs', rain: 'weather', remind: 'remind' };
const noticesInUse = () => NOTICES.filter(notice => tabOn(NOTICE_TAB[notice]));

/* ---------- in the settings ---------- */
const tabSwitch = tab => ALWAYS_SHOWN.includes(tab) ? '' : `<button class="tog" role="switch" aria-checked="${tabOn(tab)}" data-do="showtab:${tab}" aria-label="${tr('tab.' + tab)}"></button>`;
const moveButton = (tab, by, symbol, name, possible) => bt(`move:${tab},${by}`, symbol, name, `n sm${possible ? '' : ' none'}`);
SUB.tabs = () => back(tr('settings.tabs')) + useRow() + `<div class="hint">${tr('settings.tabs_hint')}</div>`
  + allTabs().map(([tab, symbol], i, all) => `<div class="row">${I(symbol)}<span class="g">${tr('tab.' + tab)}</span>${moveButton(tab, -1, 'up', tr('settings.move_up'), i > 0)}${moveButton(tab, 1, 'dn', tr('settings.move_down'), i < all.length - 1)}<span class="tog-place">${tabSwitch(tab)}</span></div>`).join('')
  + (tabOn('weather') ? toggle(tr('settings.forecast'), cfg.forecast, 'forecast') : '');

const codes = () => CODER_TABS.some(tabOn);
const useRow = () => line(tr('use.title'), `<div class="seg">${[['general', !codes()], ['coder', codes()]].map(([use, on]) => `<button data-do="use:${use}" aria-pressed="${on}">${tr('use.' + use)}</button>`).join('')}</div>`);
Object.assign(A, {
  showtab(tab) { showTab(tab, !tabOn(tab)) },
  use(kind) { CODER_TABS.forEach(tab => showTab(tab, kind === 'coder')) },
  move(change) {
    const [tab, by] = change.split(','), order = allTabs().map(([name]) => name), from = order.indexOf(tab), to = from + +by;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    cfg.tabs = order; store('cfg', cfg);
  }
});
