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
/* the handle is also where the keyboard moves it from */
const grip = tab => `<span class="grip" tabindex="0" role="button" data-name="${tab}" aria-label="${tr('settings.move_tab', { tab: tr('tab.' + tab) })}">${I('grip')}</span>`;
SUB.tabs = () => back(tr('settings.tabs')) + `<div class="card">${useRows()}</div>` + `<div class="hint">${tr('settings.tabs_hint')}</div>`
  + `<div class="tab-list">${allTabs().map(([tab, symbol]) => `<div class="row" data-tab-item="${tab}">${grip(tab)}${I(symbol)}<span class="g">${tr('tab.' + tab)}</span><span class="tog-place">${tabSwitch(tab)}</span></div>`).join('')}</div>`
  + (tabOn('weather') ? toggle(tr('settings.forecast'), cfg.forecast, 'forecast') : '');

const codes = () => CODER_TABS.some(tabOn);
function showCoderTabs(isShown) { CODER_TABS.forEach(tab => showTab(tab, isShown)) }
/* one does not depend on the other: Rick is not only for who codes, nor the other way round */
const useRows = () => rowSaying(tr('rick.use'), tr('use.rick_hint'), switchFor('rickon', cfg.rick.on, tr('rick.use')), I('rick')) + rowSaying(tr('use.tools'), tr('use.tools_hint'), switchFor('codertools', codes(), tr('use.tools')), I('code'));
Object.assign(A, {
  showtab(tab) { showTab(tab, !tabOn(tab)) },
  codertools() { showCoderTabs(!codes()) }
});
