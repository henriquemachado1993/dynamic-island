/* The forecast of any place, for whoever asks Rick: one of the list is known by its name, and another is looked for. It
   is asked for whatever is on the screen, and nothing joins the list of the user because of that. */

const PLACES_COMPARED = 10, LONGEST_PLACE = 80;
/* "Paris, Texas" is ['paris', 'texas'] */
const placeWords = name => name.slice(0, LONGEST_PLACE).split(',').map(part => plainWord(part).trim()).filter(Boolean);
function savedPlace(name) {
  const [wanted, ...near] = placeWords(name);
  return near.length ? undefined : shownCities().find(city => city.key !== HERE && plainWord(city.name) === wanted);
}
/* { name, lat, lon, key, region }, or undefined when there is no such place */
async function findPlace(name) {
  const [wanted, ...near] = placeWords(name);
  if (!wanted) return;
  const found = await askPlaces(name.slice(0, LONGEST_PLACE).split(',')[0].trim(), near.length ? PLACES_COMPARED : 1);
  const isNear = place => { const around = plainWord([place.admin1, place.country, place.country_code].filter(Boolean).join(' ')); return near.every(part => around.includes(part)) };
  const place = found.find(isNear) ?? found[0];
  if (!place) return;
  const city = { name: place.name, lat: place.latitude, lon: place.longitude };
  return { ...city, key: cityKey(city), region: [place.admin1, place.country].filter(Boolean).join(', ') };
}
/* without a name, the main one */
const placeAsked = async name => name ? savedPlace(name) ?? await findPlace(name) : shownCities().find(isMain);

/* what is known of it now, asked for again only when it is old */
async function forecastOf(city) {
  if (city.key === HERE && city.lat == null) { await findHere(); city = shownCities().find(({ key }) => key === HERE) ?? city }
  if (city.lat != null && isForecastOld(city)) try { forecasts.set(city.key, { at: Date.now(), data: (await askForecasts([city]))[0] }) } catch (reason) { console.error('weather asked', reason) }
  return forecasts.get(city.key)?.data;
}
async function detailsOf(city) {
  await Promise.all([airs.want(city), skyDetails.want(city)]);
  return { air: airs.of(city.key)?.current, more: skyDetails.of(city.key) };
}

/* the forecast speaks in the clock of the place, and this is the real moment of one of its hours */
const momentIn = ({ utc_offset_seconds: offset = 0 }, hour) => Date.parse(hour + 'Z') - offset * 1000;
const HOURS_AHEAD = 12;
/* [{ hour: '16:00', chance, degrees }] of the next hours, in the clock of the place */
function hoursAhead(data, now = Date.now()) {
  const { time = [], precipitation_probability: chances = [], temperature_2m: degrees = [] } = data?.hourly ?? {};
  return time.map((hour, i) => ({ hour: clockIn(hour), at: momentIn(data, hour), chance: chances[i], degrees: degrees[i] })).filter(({ at }) => at > now - 3600000).slice(0, HOURS_AHEAD);
}
