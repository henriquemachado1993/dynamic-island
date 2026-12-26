const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');
const { forecastAt } = require('./sample-forecast.js');

const FILES = ['modules.js', 'weather.js', 'weather-cities.js', 'weather-details.js', 'weather-technical.js', 'color-math.js', 'sky-colors.js', 'weather-page.js'];
const lisbon = { name: 'Lisboa', lat: 38.7, lon: -9.1 }, tokyo = { name: 'Tóquio', lat: 35.7, lon: 139.7 };
function load(cfg, whereAmI, isSeen = false) {
  const urls = [], S = isSeen ? { exp: 'hub', tab: 'weather' } : {};
  const known = {
    cfg: { forecast: true, hidden: [], ...cfg }, P: {}, SUB: {}, S, A: {}, H: {}, N: {}, LEAVE_PAGE: {}, TAB_SHOWN: {}, weather: null, WHITE: [1, 1, 1], tr: String, esc: String, I: String, dateText: String, locale: () => 'en', p2: String, languageInUse: () => 'en',
    draw() {}, typeIn() {}, store() {}, allowed: () => false, setInterval() {}, AbortSignal, T_: { core: { invoke: whereAmI } },
    fetch: async url => { urls.push(url); const many = url.match(/latitude=([^&]*)/)?.[1].split(',').length; return { ok: true, json: async () => many > 1 ? Array.from({ length: many }, (_, i) => forecastAt({ degrees: 10 + i })) : forecastAt({ degrees: 10 }) } }
  };
  return { urls, known, ...loadScripts(FILES, known, ['loadWeather', 'weatherPlace', 'weatherBlocked', 'shownCities', 'H', 'A', 'S', 'cfg', 'mainForecast: () => weather', 'found: list => { places = list }']) };
}
const recife = async () => ({ lat: -8.1, lon: -34.9 });
const settled = () => new Promise(resolve => setTimeout(resolve, 5));

test('without a city the forecast is for where the computer is', async () => {
  const { urls, loadWeather } = load({}, recife);
  await loadWeather();
  assert.match(urls[0], /latitude=-8\.1&longitude=-34\.9/);
});

test('a picked city wins, and the location is not even asked for', async () => {
  let asked = 0;
  const { urls, loadWeather } = load({ city: lisbon }, async () => { asked++; return recife() }, true);
  await loadWeather();
  assert.match(urls[0], /latitude=38\.7&/);
  assert.equal(asked, 0);
});

test('with location off nothing is sent, and the tab offers a way out', async () => {
  const { urls, loadWeather, weatherBlocked, H } = load({}, () => Promise.reject('denied'));
  await loadWeather();
  assert.deepEqual(urls, []);
  assert.ok(weatherBlocked());
  assert.match(H.weather(), /locationsettings[\s\S]*data-text="city"/);
});

test('with its tab hidden, or turned off, nothing is asked or sent', async () => {
  for (const off of [{ hidden: ['weather'] }, { forecast: false }]) {
    let asked = 0;
    const { urls, loadWeather } = load(off, async () => { asked++ });
    await loadWeather();
    assert.deepEqual([asked, urls.length], [0, 0]);
  }
});

test('closed, only the main city is asked for; on screen all of them, in one request', async () => {
  const closed = load({ city: lisbon, cities: [lisbon, tokyo] }, recife), open = load({ city: lisbon, cities: [lisbon, tokyo] }, recife, true);
  await closed.loadWeather(); await open.loadWeather();
  assert.equal(closed.urls.length, 1); assert.match(closed.urls[0], /latitude=38\.7&/);
  assert.equal(open.urls.length, 1); assert.match(open.urls[0], /latitude=38\.7,35\.7&longitude=-9\.1,139\.7&/);
});

test('a city picked before there was a list is still there, and is the main one', () => {
  const { shownCities } = load({ city: lisbon }, recife);
  assert.deepEqual([...shownCities().map(({ name }) => name)], ['Lisboa']);
});

test('another city becomes the main one at once, and where the computer is stays in the list', async () => {
  const { loadWeather, A, cfg, shownCities, mainForecast } = load({ cities: [lisbon] }, recife, true);
  await loadWeather();
  assert.equal(mainForecast().current.temperature_2m, 10);
  A.maincity('38.7,-9.1');
  assert.equal(cfg.city.name, 'Lisboa'); assert.equal(mainForecast().current.temperature_2m, 11);
  assert.deepEqual([...shownCities().map(({ key }) => key)], ['here', '38.7,-9.1']);
  A.maincity('here'); assert.equal(cfg.city, null);
});

test('a city is added once and leaves the list, but never the main one', async () => {
  const { A, S, cfg, found } = load({ city: lisbon }, recife, true), result = { name: 'Tóquio', latitude: 35.7, longitude: 139.7 };
  for (let i = 0; i < 2; i++) { found([result]); A.city(0) }
  await settled();
  assert.deepEqual([...cfg.cities.map(({ name }) => name)], ['Lisboa', 'Tóquio']);
  assert.equal(S.city, '35.7,139.7'); assert.equal(cfg.city.name, 'Lisboa');
  A.dropcity('38.7,-9.1'); A.dropcity('35.7,139.7');
  assert.deepEqual([...cfg.cities.map(({ name }) => name)], ['Lisboa']);
  assert.equal(S.city, null);
});

test('the details and the technical figures are asked for only when they are opened', async () => {
  const { urls, loadWeather, A, H } = load({ city: lisbon }, recife, true);
  await loadWeather();
  const asked = part => urls.filter(url => url.includes(part)).length;
  assert.match(H.weather(), /wholeweather/); assert.doesNotMatch(H.weather(), /data-do="pick"/);
  assert.deepEqual([asked('moon_phase'), asked('hPa')], [0, 0]);
  A.wholeweather(); await settled();
  assert.deepEqual([asked('moon_phase'), asked('hPa')], [1, 0]);
  A.technical(); await settled(); A.technical(); A.technical(); await settled();
  assert.equal(asked('hPa'), 1);
});

test('with many cities the first screen has four, always with the main one and the one in view, and a way to the others', async () => {
  const cities = Array.from({ length: 9 }, (_, i) => ({ name: 'City' + i, lat: i, lon: i })), { loadWeather, S, H } = load({ city: cities[6], cities }, recife, true);
  await loadWeather(); S.city = '8,8';
  const chips = H.weather().match(/<div class="weather-cities">.*?<\/div>/s)[0];
  assert.deepEqual([...chips.matchAll(/<span>(City\d)/g)].map(([, name]) => name), ['City0', 'City1', 'City6', 'City8']);
  assert.match(chips, /data-do="wholeweather"[^>]*>\+5</);
});

test('the wind is told by where it comes from, in the letters of each language', () => {
  const { sourceFiles, readSource } = require('../load-scripts.js');
  for (const [file, name] of [['lang/pt.js', 'SE'], ['lang/en.js', 'SE']]) {
    assert.ok(sourceFiles.includes(file));
    const letters = readSource(file).match(/'weather\.compass': '([^']+)'/)[1].split(' ');
    assert.equal(letters.length, 8); assert.equal(letters[3], name);
  }
});

test('a city is added from the whole forecast, with the search inside the list', async () => {
  const { loadWeather, A, S, H } = load({ city: lisbon }, recife, true);
  await loadWeather(); A.wholeweather(); await settled();
  assert.match(H.weather(), /weather-side[\s\S]*data-do="pick"[\s\S]*weather-main/);
  A.pick();
  assert.match(H.weather(), /weather-side[\s\S]*data-text="city"[\s\S]*weather-main/);
  A.endpick(); assert.equal(S.picking, false);
});
