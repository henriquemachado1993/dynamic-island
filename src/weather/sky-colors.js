/* The sky of a forecast, all in numbers: its two colours, and how much sun, cloud, rain and so on it has. Nothing here
   jumps: from night to day and from cold to hot every number goes through all that is between, and sky-scene.js takes one
   sky to the next the same way. */

const SKY_TONES = { night: ['#070b1c', '#1c2a55'], edge: ['#2c2f68', '#c0604a'], day: ['#0f4a98', '#3f86c6'] };
const HOT = fromHex('#d8682a'), COLD = fromHex('#8fc3dc'), DULL_DAY = fromHex('#667689'), DULL_NIGHT = fromHex('#1d222e'), DARK_DAY = fromHex('#363c4c');
/* hours around the rise and the set of the sun while it gets light, and while the horizon is red */
const TWILIGHT = 0.8, RED_LASTS = 1.6;
/* what is written on the sky is white and has to read, also under a cloud */
const SKY_TEXT_LEAST = 4.9;
const within = (value, from = 0, to = 1) => Math.min(to, Math.max(from, value));
/* from 0 to 1 as `value` goes from one to the other, without a corner at the ends */
const eased = (from, to, value) => { const share = within((value - from) / (to - from)); return share * share * (3 - 2 * share) };

const hourIn = text => +text.slice(11, 13) + +text.slice(14, 16) / 60;
/* the hour in the city, whatever the clock of this computer says */
const cityHour = ({ utc_offset_seconds: offset }, now) => ((now / 1000 + offset) / 3600 % 24 + 24) % 24;
/* how light it is, how red the horizon is, and how far the sun has gone, from 0 to 1 */
function sunOf({ current, daily, utc_offset_seconds }, now) {
  const rises = hourIn(daily.sunrise[0]), length = (hourIn(daily.sunset[0]) - rises + 24) % 24;
  // Near the poles it may not rise or set for months.
  if (!length) return { light: current.is_day, red: 0, gone: 0.5 };
  const hour = cityHour({ utc_offset_seconds }, now), after = (hour - rises + 24) % 24, fromNoon = Math.abs((after - length / 2 + 36) % 24 - 12), inside = length / 2 - fromNoon;
  return { light: eased(-TWILIGHT, TWILIGHT, inside), red: 1 - eased(0, RED_LASTS, Math.abs(inside)), gone: after <= length ? after / length : after - length < 12 - length / 2 ? 1 : 0 };
}
/* the numbers of the World Meteorological Organization */
const RAINS = { 51: 0.25, 53: 0.35, 55: 0.45, 56: 0.3, 57: 0.45, 61: 0.45, 63: 0.7, 65: 1, 66: 0.5, 67: 0.8, 80: 0.5, 81: 0.75, 82: 1, 95: 0.9, 96: 1, 99: 1 };
const SNOWS = { 71: 0.4, 73: 0.7, 75: 1, 77: 0.4, 85: 0.6, 86: 1 };
const CLOUDS = [0, 0.25, 0.5, 1];
function airOf({ weather_code: code, cloud_cover: cover }) {
  const rain = RAINS[code] ?? 0, snow = SNOWS[code] ?? 0, fog = code === 45 || code === 48 ? 1 : 0, storm = code >= 95 ? 1 : 0;
  return { rain, snow, fog, storm, clouds: rain || snow ? 1 : fog ? 0.5 : CLOUDS[code] ?? (cover ?? 100) / 100 };
}
function skyTone(at, { light, red }, { rain, snow, fog, storm, clouds }, degrees) {
  const dull = Math.max(eased(0.5, 1, clouds) * 0.65, fog * 0.8, rain * 0.72, snow * 0.6, storm * 0.85), [night, edge, day] = [SKY_TONES.night, SKY_TONES.edge, SKY_TONES.day].map(tones => fromHex(tones[at]));
  // The heat and the cold show near the ground, and by day.
  const felt = (at ? 1 : 0.12) * (0.45 + light * 0.55);
  let color = mixed(mixed(night, day, light), edge, red * (1 - dull * 0.6));
  color = mixed(color, HOT, eased(22, 42, degrees) * 0.7 * felt);
  color = mixed(color, COLD, (1 - eased(-12, 12, degrees)) * 0.5 * felt);
  color = mixed(color, mixed(DULL_NIGHT, mixed(DULL_DAY, DARK_DAY, storm), light), dull);
  const veil = Math.max(clouds * 0.16, fog * 0.24) * (0.5 + light * 0.5);
  for (let i = 0; i < 200 && contrastOf(WHITE, mixed(color, WHITE, veil)) < SKY_TEXT_LEAST; i++) color = color.map(v => v * 0.99);
  return color;
}
function skyOf(forecast, now) {
  const sun = sunOf(forecast, now), air = airOf(forecast.current), { temperature_2m: degrees, wind_speed_10m: wind } = forecast.current, clear = 1 - eased(0.5, 1, air.clouds), full = 0.5 + sun.light * 0.5;
  const thick = eased(0.5, 1, air.clouds) * (1 - air.fog);
  return {
    top: skyTone(0, sun, air, degrees), bottom: skyTone(1, sun, air, degrees),
    sun: sun.light * clear * (1 - air.fog), sunX: 0.1 + sun.gone * 0.8, sunY: 0.55 - Math.sin(sun.gone * Math.PI) * 0.5, stars: (1 - sun.light) * clear * (1 - air.fog),
    thin: eased(0, 0.3, air.clouds) * (1 - thick) * (1 - air.fog) * full, thick: thick * full, mist: air.fog * full,
    rain: air.rain, snow: air.snow, storm: air.storm, wind: Math.min(wind, 90)
  };
}
/* some of the way from one sky to another */
const skyBetween = (from, to, share) => Object.fromEntries(Object.entries(to).map(([name, value]) => [name, Array.isArray(value) ? mixed(from[name], value, share) : from[name] + (value - from[name]) * share]));
