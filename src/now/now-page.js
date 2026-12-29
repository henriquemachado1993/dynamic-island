/* The first tab: the time, what is happening, what comes next, and the controls used every day. */

const whyNoWeather = () => !cfg.forecast ? 'now.enable_weather' : weatherBlocked() ? 'now.no_location' : weatherError ? 'now.no_weather' : 'weather.loading';
const weatherCorner = () => {
  if (!weather) return tabOn('weather') ? `<button class="hint${weatherBlocked() && cfg.forecast ? ' warned' : ''}" data-do="tab:weather">${tr(whyNoWeather())}</button>` : '';
  const { weather_code: code, is_day, temperature_2m } = weather.current, [symbol, name] = sky(code, is_day);
  return `<button class="wnow" data-do="tab:weather"><span>${I(symbol)}${deg(temperature_2m)}</span><small>${name}</small></button>`;
};
const nowHead = () => `<div class="r now-head">${cfg.rick.on ? ballButton(orb()) : ''}<div class="g"><span class="big">${T('hm')}</span><button class="date" data-do="cal" aria-expanded="${showCal}">${now({ weekday: 'long', day: 'numeric', month: 'long' })}</button></div>${weatherCorner()}</div>`;

/* Claude's first limit, the one of the session */
function planRow() {
  const first = lead();
  // Nothing used yet is nothing to tell: the agents' tab still has it.
  if (!first?.percent) return '';
  const left = 100 - first.percent;
  return `<button class="row plan" data-do="usage">${mark()}<span>${esc(label(first.label))}</span><span class="track">${shareBar(left)}</span><b class="num">${shareText(left)}</b></button>`;
}
/* with Rick on, what is typed goes to his own line (rick-view.js) */
H.now = () => nowHead() + (showCal ? calendarPage() : happeningCard() + nextRow() + (cfg.rick.on ? '' : askLine()) + switchRows() + actions() + planRow());

const answerWhenShown = TAB_SHOWN.now;
TAB_SHOWN.now = shown => { answerWhenShown(shown); if (!shown) showsAll = finishedHere = false };
