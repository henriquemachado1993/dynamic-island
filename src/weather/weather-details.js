/* What only the whole forecast shows: the air, the moon and the technical figures. Each is asked for when it comes on
   screen, for the city in view, and kept for some time. */

const AIR_LASTS_MS = 3600000;
/* `ask` gets a city and gives its answer, which is kept for `lasts` */
function keptAnswers(name, ask, lasts) {
  const kept = new Map();
  return {
    of: key => kept.get(key)?.data,
    hasFailed: key => !!kept.get(key)?.failed,
    async want(city) {
      const old = kept.get(city.key);
      if (city.lat == null || (old && Date.now() - old.at < (old.failed ? RETRY_MS : lasts))) return;
      kept.set(city.key, { at: Date.now(), data: old?.data });
      try { kept.set(city.key, { at: Date.now(), data: await ask(city) }) } catch (reason) { console.error(name, reason); kept.set(city.key, { at: Date.now(), data: old?.data, failed: true }) }
      draw();
    }
  };
}
const askMore = fields => city => getJson(`https://api.open-meteo.com/v1/forecast?${placesOf([city])}&forecast_days=1${fields}`);

const POLLENS = ['alder', 'birch', 'grass', 'mugwort', 'olive', 'ragweed'];
const airs = keptAnswers('air', city => getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${placesOf([city])}`
  + `&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust,${POLLENS.map(name => name + '_pollen').join()}`), AIR_LASTS_MS);
const skyDetails = keptAnswers('weather details', askMore('&current=wind_direction_10m,wind_gusts_10m,dew_point_2m,pressure_msl,visibility,cloud_cover'
  + '&daily=moon_phase,moonrise,moonset'), FRESH_MS);

const PRESSURE_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100, 70, 50, 30];
const LEVEL_FIELDS = ['geopotential_height', 'temperature', 'dew_point', 'relative_humidity', 'cloud_cover', 'wind_speed', 'wind_direction'];
const technicals = keptAnswers('technical weather', askMore('&current=surface_pressure,cape,freezing_level_height,vapour_pressure_deficit,cloud_cover_low,cloud_cover_mid,cloud_cover_high,rain,showers,snowfall,snow_depth'
  + ',wind_speed_80m,wind_speed_120m,wind_speed_180m,wind_direction_80m,wind_direction_120m,wind_direction_180m,temperature_80m,temperature_120m,temperature_180m'
  + ',shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,terrestrial_radiation,uv_index_clear_sky'
  + ',soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm'
  + ',' + PRESSURE_LEVELS.flatMap(level => LEVEL_FIELDS.map(field => `${field}_${level}hPa`)).join()
  + '&daily=sunshine_duration,daylight_duration,shortwave_radiation_sum,precipitation_hours,rain_sum,showers_sum,snowfall_sum,et0_fao_evapotranspiration'), AIR_LASTS_MS);

/* asks only for what is on screen */
function lookAtWeather() {
  if (!forecastOn() || !isWeatherSeen()) return;
  const city = cityInView();
  if (shownCities().some(isForecastOld) && Date.now() - weatherAt > (weatherError ? RETRY_MS : 1000)) loadWeather();
  airs.want(city);
  if (S.wholeWeather) skyDetails.want(city);
  if (S.wholeWeather && S.technical) technicals.want(city);
}
Object.assign(A, {
  wholeweather() { S.wholeWeather = !S.wholeWeather; lookAtWeather() },
  technical() { S.technical = !S.technical; lookAtWeather() },
  hoursof(measure) { S.hoursOf = measure }
});
