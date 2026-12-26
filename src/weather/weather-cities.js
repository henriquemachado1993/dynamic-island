/* The places whose weather is followed. The main one, `cfg.city`, or where the computer is when there is none, is what the
   closed island, the first tab and the rain notice show. */

Object.assign(P, {
  mappin: '<path d="M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  star: '<path d="m12 4 2.500 5.200 5.700.8-4.100 4 1 5.600L12 17l-5.100 2.600 1-5.600-4.100-4 5.700-.8z"/>'
});
const HERE = 'here', MOST_CITIES = 20;
/* what the search found, or how it is going */
let places = null, query = '';
const cityKey = city => city ? `${city.lat},${city.lon}` : HERE;
const isMain = city => city.key === cityKey(cfg.city);
/* a city picked before there was a list is in it too */
function savedCities() {
  const saved = cfg.cities ?? [];
  return !cfg.city || saved.some(city => cityKey(city) === cityKey(cfg.city)) ? saved : [cfg.city, ...saved];
}
/* who only picked cities is not asked where the computer is */
const knowsHere = () => !cfg.city || !!cfg.withhere;
const shownCities = () => [...knowsHere() ? [{ ...here, key: HERE, name: tr('weather.my_location') }] : [], ...savedCities().map(city => ({ ...city, key: cityKey(city) }))];
/* the one the tab shows: the main one until another is picked */
const cityInView = () => { const cities = shownCities(); return cities.find(city => city.key === S.city) ?? cities.find(isMain) };
const forecastInView = () => forecasts.get(cityInView().key)?.data;
const hasRoom = () => shownCities().length < MOST_CITIES;

const askPlaces = async (name, most) => (await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=${most}&language=${languageInUse()}&format=json&name=${encodeURIComponent(name)}`)).results ?? [];
async function searchCity(name) {
  query = name; places = 'loading'; draw();
  try { places = await askPlaces(name, 4) } catch (reason) { console.error('city search', reason); places = 'error' }
  draw();
}
function keepCities(cities) { cfg.cities = cities; store('cfg', cfg) }
function endSearch() { places = null; query = ''; S.picking = false }
function addCity({ name, latitude, longitude }) {
  const city = { name, lat: latitude, lon: longitude }, key = cityKey(city), saved = savedCities();
  if (!saved.some(other => cityKey(other) === key)) keepCities([...saved, city]);
  // With no way to know where the computer is, the first city is the main one.
  if (!weatherPlace()) { cfg.city = city; store('cfg', cfg) }
  S.city = key;
}
LEAVE_PAGE.weather = () => { const wasInside = S.picking || S.wholeWeather; if (S.picking) endSearch(); else S.wholeWeather = false; return !!wasInside };
Object.assign(A, {
  pick() { S.picking = true; draw(); typeIn('city') }, endpick: endSearch,
  seecity(key) { S.city = key; lookAtWeather() },
  city(i) { addCity(places[i]); endSearch(); loadWeather() },
  here() { cfg.withhere = true; store('cfg', cfg); S.city = HERE; endSearch(); loadWeather() },
  maincity(key) {
    // Where the computer is stays in the list when a city takes its place.
    if (!cfg.city) cfg.withhere = true;
    const saved = savedCities();
    cfg.city = saved.find(city => cityKey(city) === key) ?? null;
    keepCities(saved); useMainForecast();
    if (!weather) loadWeather();
  },
  dropcity(key) {
    if (key === cityKey(cfg.city)) return;
    if (key === HERE) cfg.withhere = false;
    keepCities(savedCities().filter(city => cityKey(city) !== key)); forecasts.delete(key);
    if (S.city === key) S.city = null;
  }
});

const useHere = () => `<button class="row" data-do="here">${I('mappin')}<span class="g">${tr('weather.use_location')}</span></button>`;
const locationOff = () => `<div class="zone">${tr('weather.location_off')}</div><button class="row" data-do="locationsettings">${I('mappin')}<span class="g">${tr('weather.open_location')}</span>${I('open')}</button>`;
const search = (asks = tr('weather.type_city')) => `<input class="field" data-text="city" placeholder="${asks}" value="${esc(query)}" autocomplete="off" aria-label="${tr('weather.city')}">`
  + (places === 'loading' ? `<div class="hint">${tr('weather.searching')}</div>` : places === 'error' ? `<div class="hint">${tr('common.offline')}</div>`
    : places ? places.length ? places.map((p, i) => `<button class="row" data-do="city:${i}"><span class="g">${esc([p.name, p.admin1, p.country].filter(Boolean).join(', '))}</span></button>`).join('') : `<div class="hint">${tr('weather.no_city')}</div>`
      : `<div class="hint">${tr('weather.city_is_sent')}</div>`);
