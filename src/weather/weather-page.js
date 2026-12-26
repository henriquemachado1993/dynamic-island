/* The weather tab: a glance at the city in view and, behind a button, everything the forecast has. */

Object.assign(P, {
  wind: '<path d="M3 9h11a2.500 2.500 0 1 0-2.500-2.500M3 14h15a2.500 2.500 0 1 1-2.500 2.500"/>',
  drop: '<path d="M12 4s6 6.500 6 10.500a6 6 0 0 1-12 0C6 10.500 12 4 12 4z"/>',
  leaf: '<path d="M5 19C5 9 11 5 20 5c0 9-4 15-13 13M5 19l7-7"/>'
});
const HOURS_AT_A_GLANCE = 7, HOURS_IN_WHOLE = 9, DAYS_AT_A_GLANCE = 3, CITIES_AT_A_GLANCE = 4;

/* ---------- words for the figures ---------- */
/* the highest value of each step, and the text of the step; past the last one, the worst */
const UV_STEPS = [[2, 'low'], [5, 'moderate'], [7, 'high'], [10, 'very_high'], [Infinity, 'extreme']];
const AIR_STEPS = [[50, 'good'], [100, 'moderate'], [150, 'sensitive'], [200, 'unhealthy'], [300, 'very_unhealthy'], [Infinity, 'hazardous']];
const stepOf = (steps, value) => steps.find(([most]) => Math.round(value) <= most)[1];
const uvWord = value => tr('weather.uv_' + stepOf(UV_STEPS, value));
const airWord = value => tr('weather.air_' + stepOf(AIR_STEPS, value));
const clockIn = text => text.slice(11, 16);

/* ---------- pieces ---------- */
const HOUR_MEASURES = {
  degrees: (h, i) => deg(h.temperature_2m[i]), rain: (h, i) => (h.precipitation_probability[i] ?? 0) + '%', wind: (h, i) => Math.round(h.wind_speed_10m[i])
};
const wetShare = (percent, text = percent + '%') => percent >= 10 ? text : '';
function hoursRow(h, many, measure = 'degrees') {
  const hour = (t, i) => `<div><small>${tr('hour', { n: t.slice(11, 13) })}</small>${I(measure === 'wind' ? 'wind' : sky(h.weather_code[i], h.is_day[i])[0])}<b>${HOUR_MEASURES[measure](h, i)}</b>${measure === 'degrees' ? `<small class="wet">${wetShare(h.precipitation_probability[i]) || '&nbsp;'}</small>` : ''}</div>`;
  return `<div class="hours" style="grid-template-columns:repeat(${many},1fr)">${h.time.slice(0, many).map(hour).join('')}</div>`;
}
const WARMTHS = [[5, '#8fd0ff'], [15, '#8fe3c4'], [24, '#ffe07a'], [Infinity, '#ffa14f']];
const warmthOf = degrees => WARMTHS.find(([most]) => degrees < most)[1];
/* each day has its line from the coldest to the hottest, on the scale of all of them */
function daysCard(d, many) {
  const lows = d.temperature_2m_min.slice(0, many), highs = d.temperature_2m_max.slice(0, many), coldest = Math.min(...lows), reach = Math.max(...highs) - coldest || 1, at = degrees => (degrees - coldest) / reach * 100;
  const day = (t, i) => `<div class="weather-day"><span>${i ? dateText(new Date(t + 'T12:00'), { weekday: 'short' }).replace('.', '') : tr('common.today')}</span>${I(sky(d.weather_code[i])[0])}<small class="wet">${wetShare(d.precipitation_probability_max[i])}</small><small>${deg(lows[i])}</small>`
    + `<i class="weather-reach"><i style="left:${at(lows[i]).toFixed(1)}%;right:${(100 - at(highs[i])).toFixed(1)}%;background:linear-gradient(90deg,${warmthOf(lows[i])},${warmthOf(highs[i])})"></i></i><b>${deg(highs[i])}</b></div>`;
  return `<div class="card weather-days">${d.time.slice(0, many).map(day).join('')}</div>`;
}
function weatherHead(city, { current: c, daily: d }) {
  const [icon, text] = sky(c.weather_code, c.is_day);
  return `<div class="r weather-head"><span class="big">${deg(c.temperature_2m)}</span><div class="g"><b>${esc(city.name)}</b><small>${text}, ${tr('weather.feels', { degrees: deg(c.apparent_temperature) })}</small><small>${tr('weather.high_low', { high: deg(d.temperature_2m_max[0]), low: deg(d.temperature_2m_min[0]) })}</small></div><span class="wi">${I(icon)}</span></div>`;
}
const tile = (icon, name, inside, look = '') => `<div class="card weather-tile ${look}"><div class="weather-name">${I(icon)}${tr('weather.' + name)}</div>${inside}</div>`;
const bigFigure = (value, below = '') => `<span class="weather-figure">${value}</span><small>${below}</small>`;
const scaleBar = (look, share) => `<div class="weather-scale ${look}"><i style="left:${(within(share, 0.02, 0.98) * 100).toFixed(1)}%"></i></div>`;

/* ---------- at a glance ---------- */
const cityChip = city => {
  const data = forecasts.get(city.key)?.data;
  return `<button data-do="seecity:${esc(city.key)}" aria-pressed="${city.key === cityInView().key}">${data ? I(sky(data.current.weather_code, data.current.is_day)[0]) : ''}<span>${city.key === HERE ? tr('weather.here') : esc(city.name)}</span><b>${data ? deg(data.current.temperature_2m) : ''}</b></button>`;
};
/* the main one and the one in view are always there, in the order of the list; the others wait in See all */
function citiesAtAGlance(cities) {
  const first = cities.filter(city => isMain(city) || city.key === cityInView().key), others = cities.filter(city => !first.includes(city));
  const shown = [...first, ...others.slice(0, CITIES_AT_A_GLANCE - first.length)];
  return cities.filter(city => shown.includes(city));
}
function cityChips() {
  const cities = shownCities(), shown = citiesAtAGlance(cities), hidden = cities.length - shown.length;
  if (cities.length < 2) return '';
  return `<div class="weather-cities">${shown.map(cityChip).join('')}${hidden ? `<button class="more" data-do="wholeweather" aria-label="${tr('weather.see_all')}">+${hidden}</button>` : ''}</div>`;
}
function figuresAtAGlance(city, { current: c, daily: d }) {
  const air = airs.of(city.key)?.current.us_aqi;
  const figure = [['rain_today', (d.precipitation_probability_max[0] ?? 0) + '%'], ['wind', Math.round(c.wind_speed_10m) + ' km/h'], ['uv', `${Math.round(d.uv_index_max[0] ?? 0)} ${uvWord(d.uv_index_max[0] ?? 0)}`],
    air == null ? ['humidity', Math.round(c.relative_humidity_2m) + '%'] : ['air', `${Math.round(air)} ${airWord(air)}`]];
  return `<div class="weather-figures-row">${figure.map(([name, value]) => `<div class="card"><small>${tr('weather.' + name)}</small><b>${value}</b></div>`).join('')}</div>`;
}
const sourceName = () => `${weatherError ? tr('weather.offline') + ' ' : ''}Open-Meteo.com`;
const weatherFoot = () => `<div class="foot weather-foot"><span class="hint g">${sourceName()}</span><button class="p flat" data-do="wholeweather">${tr('weather.see_all')}</button></div>`;
const glanceAtWeather = (city, data) => weatherHead(city, data) + cityChips() + hoursRow(data.hourly, HOURS_AT_A_GLANCE) + figuresAtAGlance(city, data) + daysCard(data.daily, DAYS_AT_A_GLANCE) + weatherFoot();

/* ---------- everything ---------- */
const skyGradient = data => { const { top, bottom } = skyOf(data, Date.now()); return `background:linear-gradient(${toHex(top)},${toHex(bottom)})` };
function cityRow(city) {
  const data = forecasts.get(city.key)?.data, key = esc(city.key), main = isMain(city);
  const star = `<button data-do="maincity:${key}" aria-pressed="${main}" aria-label="${tr('weather.make_main')}" data-tip="${tr(main ? 'weather.is_main' : 'weather.make_main')}">${I('star')}</button>`;
  const drop = main ? '' : `<button data-do="dropcity:${key}" aria-label="${tr('weather.drop_city')}" data-tip="${tr('weather.drop_city')}">${I('x')}</button>`;
  return `<div class="weather-city${city.key === cityInView().key ? ' on' : ''}" style="${data ? skyGradient(data) : ''}"><button class="g" data-do="seecity:${key}"><b>${esc(city.name)}</b><small>${data ? sky(data.current.weather_code, data.current.is_day)[1] : ''}</small></button><span>${data ? deg(data.current.temperature_2m) : ''}</span><div>${drop}${star}</div></div>`;
}
const MEASURE_NAMES = { degrees: 'weather.temperature', rain: 'weather.rain', wind: 'weather.wind_kmh' };
function hoursTile(h) {
  const measure = S.hoursOf ?? 'degrees';
  return `<div class="card weather-tile full-row"><div class="weather-name"><span class="g">${tr('weather.next_hours')}</span>${Object.entries(MEASURE_NAMES).map(([name, text]) => `<button data-do="hoursof:${name}" aria-pressed="${name === measure}">${tr(text)}</button>`).join('')}</div>${hoursRow(h, HOURS_IN_WHOLE, measure)}</div>`;
}
function airTile({ current: a }) {
  if (a.us_aqi == null) return '';
  const parts = [['PM2,5', a.pm2_5], ['PM10', a.pm10], ['O₃', a.ozone], ['NO₂', a.nitrogen_dioxide], ['SO₂', a.sulphur_dioxide], ['CO', a.carbon_monoxide], [tr('weather.dust'), a.dust]];
  return tile('leaf', 'air_quality', `<span class="weather-figure">${Math.round(a.us_aqi)} <em>${airWord(a.us_aqi)}</em></span>${scaleBar('air', a.us_aqi / 300)}<small class="wrap">${parts.filter(([, value]) => value != null).map(([name, value]) => `${name} ${Math.round(value)}`).join(' · ')} µg/m³</small>`, 'two-rooms');
}
/* only Europe has it, and only in its season */
function pollenTile({ current: a }) {
  const found = POLLENS.map(name => [name, a[name + '_pollen']]).filter(([, grains]) => grains != null).sort((one, other) => other[1] - one[1]);
  return found.length ? tile('leaf', 'pollen', figures(found.slice(0, 3).map(([name, grains]) => [tr('weather.pollen_' + name), Math.round(grains)])) + `<small>${tr('weather.grains')}</small>`) : '';
}
function windTile(c, more) {
  const [n, , e, , s, , w] = windLetters(), from = more?.wind_direction_10m;
  // The arrow goes with the wind, which is told by where it comes from.
  const compass = `<svg class="weather-compass" viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="36"/><text x="45" y="21">${n}</text><text x="74" y="48.500">${e}</text><text x="45" y="77">${s}</text><text x="16" y="48.500">${w}</text>${from == null ? '' : `<path d="M45 62V29M39.500 34.500l5.500-6 5.500 6" transform="rotate(${Math.round(from) + 180} 45 45)"/>`}</svg>`;
  return tile('wind', 'wind', `${compass}<small class="mid">${Math.round(c.wind_speed_10m)} km/h${windFrom(from)}</small><small class="mid">${more ? tr('weather.gusts', { speed: Math.round(more.wind_gusts_10m) }) : ''}</small>`);
}
function sunTile(data) {
  const { light, gone } = sunOf(data, Date.now()), x = 8 + gone * 104, y = 46 - Math.sin(gone * Math.PI) * 36;
  const path = Array.from({ length: 27 }, (_, i) => `${8 + i * 4} ${(46 - Math.sin(i / 26 * Math.PI) * 36).toFixed(1)}`).join('L');
  return tile('sun', 'sun', `<svg class="weather-arc" viewBox="0 0 120 56" aria-hidden="true"><path d="M${path}"/><path d="M0 46H120"/>${light > 0.5 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>` : ''}</svg>${figures([[tr('weather.rises'), clockIn(data.daily.sunrise[0])], [tr('weather.sets'), clockIn(data.daily.sunset[0])]])}`);
}
const MOONS = ['new', 'waxing_crescent', 'first_quarter', 'waxing_gibbous', 'full', 'waning_gibbous', 'last_quarter', 'waning_crescent'];
const moonName = phase => tr('weather.moon_' + MOONS[Math.round(phase * 8) % 8]);
/* the part of the moon in the light; south of the equator it is seen the other way round */
function moonPicture(phase, isSouth) {
  const turn = Math.cos(phase * 2 * Math.PI), isFlipped = (phase > 0.5) !== isSouth;
  return `<svg class="weather-moon" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26"/><path d="M30 4A26 26 0 0 1 30 56A${(Math.abs(turn) * 26).toFixed(1)} 26 0 0 ${turn > 0 ? 0 : 1} 30 4"${isFlipped ? ' transform="matrix(-1 0 0 1 60 0)"' : ''}/></svg>`;
}
function moonTile({ moon_phase: [phase], moonrise: [rise], moonset: [set] }, isSouth) {
  if (phase == null) return '';
  const share = Math.round((1 - Math.cos(phase * 2 * Math.PI)) * 50);
  return tile('moon', 'moon', `${moonPicture(phase, isSouth)}<small class="mid">${moonName(phase)}, ${share}%</small><small class="mid">${rise && set ? tr('weather.moon_times', { rise: clockIn(rise), set: clockIn(set) }) : ''}</small>`);
}
/* `lastLook` lets the last one fill its line */
function measureTiles({ current: c, daily: d }, more, lastLook) {
  const uv = d.uv_index_max[0] ?? 0, seen = more?.visibility;
  return tile('sun', 'uv_index', `<span class="weather-figure">${Math.round(uv)} <em>${uvWord(uv)}</em></span>${scaleBar('uv', uv / 11)}<small>${tr('weather.highest_today')}</small>`)
    + tile('rain', 'rain', bigFigure(amount(d.precipitation_sum[0], 'mm', 1), tr('weather.expected_today')))
    + tile('drop', 'humidity', bigFigure(Math.round(c.relative_humidity_2m) + '%', more ? tr('weather.dew', { degrees: deg(more.dew_point_2m) }) : ''))
    + tile('cloud', 'clouds', bigFigure(Math.round(c.cloud_cover ?? 0) + '%', tr('weather.of_the_sky')))
    + tile('gauge', 'pressure', bigFigure(amount(more?.pressure_msl, 'hPa'), tr('weather.sea_level')))
    + tile('eye', 'visibility', bigFigure(seen == null ? '–' : amount(seen / 1000, 'km', seen < 10000 ? 1 : 0)), lastLook);
}
/* adding is the last line of the list, and the search opens right there */
function addCityLine() {
  if (S.picking) return `<div class="weather-search">${search(tr('weather.city_enter'))}${knowsHere() ? '' : useHere()}<button class="hint" data-do="endpick">${tr('check.cancel')}</button></div>`;
  return hasRoom() ? `<button class="weather-add" data-do="pick">${I('plus')}${tr('weather.add_city')}</button>` : '';
}
function wholeWeather(city, data) {
  const air = airs.of(city.key), more = skyDetails.of(city.key), pollen = air ? pollenTile(air) : '';
  const tiles = hoursTile(data.hourly) + `<div class="full-row">${daysCard(data.daily, data.daily.time.length)}</div>` + (air ? airTile(air) : '') + windTile(data.current, more?.current) + sunTile(data) + (more ? moonTile(more.daily, city.lat < 0) : '') + measureTiles(data, more?.current, air && !pollen ? 'two-rooms' : '') + pollen + technicalCard(city);
  return `<div class="weather-whole"><div class="weather-side">${shownCities().map(cityRow).join('')}${addCityLine()}<button class="p flat" data-do="wholeweather">${tr('weather.see_less')}</button><span class="hint">${sourceName()}</span></div><div class="weather-main">${weatherHead(city, data)}<div class="weather-tiles">${tiles}</div></div></div>`;
}

/* ---------- the tab ---------- */
H.weather = () => {
  if (!cfg.forecast) return `<div class="zone">${tr('weather.off')}</div><button class="p a flat" data-do="forecast">${tr('now.enable_weather')}</button>`;
  if (weatherBlocked()) return locationOff() + search();
  const city = cityInView(), data = forecastInView();
  if (!data && S.picking) return (knowsHere() ? '' : useHere()) + search();
  if (!data) return `<div class="zone">${weatherError ? tr('weather.failed') : tr('weather.loading')}</div>${cityChips()}<button class="row" data-do="wrefresh"><span class="g">${tr('common.retry')}</span></button><button class="hint" data-do="pick">${tr('weather.choose_city')}</button>`;
  return S.wholeWeather ? wholeWeather(city, data) : glanceAtWeather(city, data);
};
TAB_SHOWN.weather = isShown => { if (isShown) lookAtWeather() };
