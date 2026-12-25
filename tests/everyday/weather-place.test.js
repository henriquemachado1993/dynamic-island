const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const forecast = { current: { weather_code: 0 }, hourly: { precipitation_probability: [0, 0, 0], time: [] } };
function load(cfg, whereAmI) {
  const urls = [];
  const known = {
    cfg: { forecast: true, hidden: [], ...cfg }, P: {}, SUB: {}, S: {}, A: {}, H: {}, N: {}, weather: null, tr: String, esc: String, I: String, draw() {}, store() {}, allowed: () => false,
    setInterval() {}, AbortSignal, T_: { core: { invoke: whereAmI } }, fetch: async url => { urls.push(url); return { ok: true, json: async () => forecast } }
  };
  const scripts = loadScripts(['modules.js', 'weather.js'], known, ['loadWeather', 'weatherPlace', 'weatherBlocked', 'H', 'A']);
  return { urls, known, ...scripts };
}
const recife = async () => ({ lat: -8.1, lon: -34.9 });

test('without a city the forecast is for where the computer is', async () => {
  const { urls, loadWeather } = load({}, recife);
  await loadWeather();
  assert.match(urls[0], /latitude=-8\.1&longitude=-34\.9/);
});

test('a picked city wins, and the location is not even asked for', async () => {
  let asked = 0;
  const { urls, loadWeather } = load({ city: { name: 'Lisboa', lat: 38.7, lon: -9.1 } }, async () => { asked++; return recife() });
  await loadWeather();
  assert.match(urls[0], /latitude=38\.7/);
  assert.equal(asked, 0);
});

test('with location off nothing is sent, and the tab offers a way out', async () => {
  const { urls, loadWeather, weatherBlocked, H } = load({}, () => Promise.reject('denied'));
  await loadWeather();
  assert.deepEqual(urls, []);
  assert.ok(weatherBlocked());
  assert.match(H.weather(), /locationsettings[\s\S]*data-text="city"/);
});

test('with its tab hidden nothing is asked or sent', async () => {
  let asked = 0;
  const { urls, loadWeather } = load({ hidden: ['weather'] }, async () => { asked++ });
  await loadWeather();
  assert.deepEqual([asked, urls.length], [0, 0]);
});

test('turned off, it neither asks for the place nor sends anything', async () => {
  let asked = 0;
  const { urls, loadWeather } = load({ forecast: false }, async () => { asked++ });
  await loadWeather();
  assert.deepEqual([asked, urls.length], [0, 0]);
});
