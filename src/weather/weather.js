/* The forecast from Open-Meteo. Closed, the island asks only for the main place; the other cities are asked for with the
   weather on screen, all in one request. `weather` is always the one of the main place. */

let weatherError = false, weatherAt = 0, rainWarned = '';
const sky = (code, day = 1) => code === 0 ? [day ? 'sun' : 'moon', tr('sky.clear')] : code <= 2 ? ['cloud', tr('sky.few_clouds')] : code === 3 ? ['cloud', tr('sky.cloudy')]
  : code <= 48 ? ['fog', tr('sky.fog')] : code <= 57 ? ['rain', tr('sky.drizzle')] : code <= 67 ? ['rain', tr('sky.rain')] : code <= 77 ? ['snow', tr('sky.snow')]
  : code <= 82 ? ['rain', tr('sky.showers')] : code <= 86 ? ['snow', tr('sky.snow')] : ['storm', tr('sky.storm')];
const deg = n => Math.round(n) + '°';

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

/* ---------- where the computer is ---------- */
/* Asked again now and then, as it may travel, and never for who only picked cities. */
const HERE_LASTS_MS = 3600000;
let here = null, hereAt = 0, hereProblem = '';
const weatherPlace = () => cfg.city ?? here;
const weatherBlocked = () => !cfg.city && hereProblem === 'denied';
async function findHere() {
  if (here && Date.now() - hereAt < HERE_LASTS_MS) return;
  try {
    here = await T_.core.invoke('where_am_i');
    hereAt = Date.now(); hereProblem = '';
  } catch (problem) {
    // Off means off: the last known place is dropped too.
    hereProblem = problem;
    if (problem === 'denied') here = null;
  }
}

/* ---------- the forecast ---------- */
const FRESH_MS = 900000, RETRY_MS = 120000;
/* by the key of the city (weather-cities.js) */
const forecasts = new Map();
const isWeatherSeen = () => S.exp === 'hub' && S.tab === 'weather';
const placesOf = cities => `latitude=${cities.map(city => city.lat).join()}&longitude=${cities.map(city => city.lon).join()}&timezone=auto`;
const FORECAST = '&forecast_days=10&forecast_hours=12&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,cloud_cover,is_day'
  + '&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,is_day'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset';
/* one place comes by itself, and several in a list */
const askForecasts = async cities => [await getJson(`https://api.open-meteo.com/v1/forecast?${placesOf(cities)}${FORECAST}`)].flat();
async function loadWeather() {
  if (!forecastOn()) { weather = null; forecasts.clear(); return }
  weatherAt = Date.now();
  const isSeen = isWeatherSeen();
  if (!cfg.city || (isSeen && knowsHere())) await findHere();
  if (!weatherPlace()) { weather = null; weatherError = true; draw(); return }
  const cities = shownCities().filter(city => city.lat != null && (isSeen || isMain(city)));
  try {
    const answers = await askForecasts(cities);
    if (!forecastOn()) return;
    cities.forEach((city, i) => forecasts.set(city.key, { at: Date.now(), data: answers[i] }));
    weatherError = false;
    useMainForecast(); warnOfRain();
  } catch (reason) { console.error('weather', reason); weatherError = true }
  draw();
}
const useMainForecast = () => { weather = forecasts.get(cityKey(cfg.city))?.data ?? null };
const isForecastOld = city => !(Date.now() - forecasts.get(city.key)?.at < FRESH_MS);
/* rain likely within the next two hours: said once a day */
function warnOfRain() {
  if (!weather) return;
  const { time, precipitation_probability: chances } = weather.hourly, i = chances.slice(0, 3).findIndex(p => p >= 60), day = new Date().toDateString();
  if (i < 0 || weather.current.weather_code >= 51 || rainWarned === day || !allowed('rain')) return;
  rainWarned = day; flash('rain', 9000, { p: chances[i], at: time[i].slice(11) });
}
N.rain = d => [I('rain'), tr('weather.rain_coming'), tr('weather.rain_when', { percent: d.p, when: d.at })];
Object.assign(A, {
  wrefresh() { loadWeather() },
  forecast() { cfg.forecast = !cfg.forecast; store('cfg', cfg); weather = null; loadWeather() },
  locationsettings() { invoke('location_privacy') }
});
setInterval(() => { if (forecastOn() && !weatherBlocked() && Date.now() - weatherAt > (weatherError ? RETRY_MS : FRESH_MS)) loadWeather() }, 5000);
