/* The forecast from Open-Meteo, for where the computer is or for the city the user picks. */

P.mappin = '<path d="M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>';
let weatherError = false, weatherAt = 0, rainWarned = '', places = null, query = '';
const sky = (code, day = 1) => code === 0 ? [day ? 'sun' : 'moon', tr('sky.clear')] : code <= 2 ? ['cloud', tr('sky.few_clouds')] : code === 3 ? ['cloud', tr('sky.cloudy')]
  : code <= 48 ? ['fog', tr('sky.fog')] : code <= 57 ? ['rain', tr('sky.drizzle')] : code <= 67 ? ['rain', tr('sky.rain')] : code <= 77 ? ['snow', tr('sky.snow')]
  : code <= 82 ? ['rain', tr('sky.showers')] : code <= 86 ? ['snow', tr('sky.snow')] : ['storm', tr('sky.storm')];
const deg = n => Math.round(n) + '°';

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
/* A picked city wins; otherwise Windows says where the computer is, asked again as it may travel. */
const HERE_LASTS_MS = 3600000;
let here = null, hereAt = 0, hereProblem = '';
const weatherPlace = () => cfg.city ?? here;
const weatherBlocked = () => !cfg.city && hereProblem === 'denied';
async function findHere() {
  if (cfg.city || (here && Date.now() - hereAt < HERE_LASTS_MS)) return;
  try {
    here = await T_.core.invoke('where_am_i');
    hereAt = Date.now(); hereProblem = '';
  } catch (problem) {
    // Off means off: the last known place is dropped too.
    hereProblem = problem;
    if (problem === 'denied') here = null;
  }
}
async function loadWeather() {
  if (!forecastOn()) { weather = null; return }
  weatherAt = Date.now();
  await findHere();
  const place = weatherPlace();
  if (!place) { weather = null; weatherError = true; draw(); return }
  try {
    const data = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&timezone=auto&forecast_days=5&forecast_hours=12`
      + '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,is_day'
      + '&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
    if (weatherPlace() !== place || !forecastOn()) return;
    weather = data; weatherError = false;
    // Rain likely within the next two hours: say so once.
    const h = data.hourly, i = h.precipitation_probability.slice(0, 3).findIndex(p => p >= 60);
    const day = new Date().toDateString();
    if (i >= 0 && data.current.weather_code < 51 && rainWarned !== day && allowed('rain')) {
      rainWarned = day; flash('rain', 9000, { p: h.precipitation_probability[i], at: h.time[i].slice(11) });
    }
  } catch (reason) { console.error('weather', reason); weatherError = true }
  draw();
}
async function searchCity(name) {
  query = name; places = 'loading'; draw();
  try {
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=4&language=${languageInUse()}&format=json&name=${encodeURIComponent(name)}`);
    places = data.results ?? [];
  } catch (reason) { console.error('city search', reason); places = 'error' }
  draw();
}

const useHere = () => `<button class="row" data-do="here"><span class="g">${tr('weather.use_location')}</span></button>`;
const locationOff = () => `<div class="zone">${tr('weather.location_off')}</div><button class="row" data-do="locationsettings">${I('mappin')}<span class="g">${tr('weather.open_location')}</span>${I('open')}</button>`;
const search = () => `<input class="field" data-text="city" placeholder="${tr('weather.type_city')}" value="${esc(query)}" autocomplete="off" aria-label="${tr('weather.city')}">`
  + (places === 'loading' ? `<div class="hint">${tr('weather.searching')}</div>` : places === 'error' ? `<div class="hint">${tr('common.offline')}</div>`
    : places ? places.length ? places.map((p, i) => `<button class="row" data-do="city:${i}"><span class="g">${esc([p.name, p.admin1, p.country].filter(Boolean).join(', '))}</span></button>`).join('') : `<div class="hint">${tr('weather.no_city')}</div>`
      : `<div class="hint">${tr('weather.city_is_sent')}</div>`);

H.weather = () => {
  if (!cfg.forecast) return `<div class="zone">${tr('weather.off')}</div><button class="p a flat" data-do="forecast">${tr('now.enable_weather')}</button>`;
  if (S.picking) return (cfg.city ? useHere() : '') + search();
  if (weatherBlocked()) return locationOff() + search();
  if (!weather) return `<div class="zone">${weatherError ? tr('weather.failed') : tr('weather.loading')}</div><button class="row" data-do="wrefresh"><span class="g">${tr('common.retry')}</span></button><button class="hint" data-do="pick">${tr('weather.choose_city')}</button>`;
  const c = weather.current, h = weather.hourly, d = weather.daily, [icon, text] = sky(c.weather_code, c.is_day);
  return `<div class="r" style="padding:2px 6px"><span class="big">${deg(c.temperature_2m)}</span><div class="g"><b>${text}</b><small>${tr('weather.details', { feels: deg(c.apparent_temperature), humidity: Math.round(c.relative_humidity_2m), wind: Math.round(c.wind_speed_10m) })}</small></div><span class="wi">${I(icon)}</span></div>
    <div class="hours">${h.time.slice(0, 7).map((t, i) => `<div><small>${tr('hour', { n: t.slice(11, 13) })}</small>${I(sky(h.weather_code[i], h.is_day[i])[0])}<b>${deg(h.temperature_2m[i])}</b><small class="wet">${h.precipitation_probability[i] >= 10 ? h.precipitation_probability[i] + '%' : '&nbsp;'}</small></div>`).join('')}</div>
    <div class="card">${d.time.map((t, i) => `<div class="row day"><span style="width:44px">${i ? dateText(new Date(t + 'T12:00'), { weekday: 'short' }).replace('.', '') : tr('common.today')}</span>${I(sky(d.weather_code[i])[0])}<span class="g">${d.precipitation_probability_max[i] >= 10 ? `<small class="wet">${tr('weather.rain_chance', { percent: d.precipitation_probability_max[i] })}</small>` : ''}</span><small>${deg(d.temperature_2m_min[i])}</small><b>${deg(d.temperature_2m_max[i])}</b></div>`).join('')}</div>
    <div class="foot"><button class="hint" data-do="pick">${tr('weather.change_city', { city: cfg.city ? esc(cfg.city.name) : tr('weather.my_location') })}</button><span class="hint">${weatherError ? tr('weather.offline') + ' ' : ''}Open-Meteo.com</span></div>`;
};
N.rain = d => [I('rain'), tr('weather.rain_coming'), tr('weather.rain_when', { percent: d.p, when: d.at })];
Object.assign(A, {
  city(i) { const p = places[i]; cfg.city = { name: p.name, lat: p.latitude, lon: p.longitude }; store('cfg', cfg); places = null; query = ''; S.picking = false; weather = null; loadWeather() },
  pick() { S.picking = true }, wrefresh() { loadWeather() },
  here() { cfg.city = null; store('cfg', cfg); S.picking = false; weather = null; loadWeather() },
  forecast() { cfg.forecast = !cfg.forecast; store('cfg', cfg); weather = null; loadWeather() },
  locationsettings() { invoke('location_privacy') }
});

const FRESH_MS = 900000, RETRY_MS = 120000;
setInterval(() => { if (forecastOn() && !weatherBlocked() && Date.now() - weatherAt > (weatherError ? RETRY_MS : FRESH_MS)) loadWeather() }, 5000);
