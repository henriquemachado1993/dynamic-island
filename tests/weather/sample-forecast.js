/* A forecast as Open-Meteo gives it, in UTC, for the tests. */
const hours = Array.from({ length: 12 }, (_, i) => i), days = Array.from({ length: 10 }, (_, i) => i);
const forecastAt = ({ degrees = 20, code = 0, clouds = 0, wind = 10, sunrise = '06:00', sunset = '18:00', isDay = 1 } = {}) => ({
  utc_offset_seconds: 0,
  current: { temperature_2m: degrees, apparent_temperature: degrees, weather_code: code, relative_humidity_2m: 60, wind_speed_10m: wind, cloud_cover: clouds, is_day: isDay },
  hourly: { time: hours.map(h => `2026-12-25T${String(h).padStart(2, '0')}:00`), temperature_2m: hours.map(() => degrees), precipitation_probability: hours.map(() => 0), weather_code: hours.map(() => code), wind_speed_10m: hours.map(() => wind), is_day: hours.map(() => 1) },
  daily: { time: days.map(d => `2027-01-${String(d + 1).padStart(2, '0')}`), weather_code: days.map(() => code), temperature_2m_max: days.map(d => degrees + d), temperature_2m_min: days.map(() => degrees - 5), precipitation_probability_max: days.map(() => 0), precipitation_sum: days.map(() => 0), uv_index_max: days.map(() => 5), sunrise: days.map(() => `2026-12-25T${sunrise}`), sunset: days.map(() => `2026-12-25T${sunset}`),
    moon_phase: [0.5], moonrise: ['2026-12-25T18:00'], moonset: ['2026-12-25T06:00'], shortwave_radiation_sum: [1], sunshine_duration: [3600], daylight_duration: [3600], rain_sum: [0], showers_sum: [0], snowfall_sum: [0], precipitation_hours: [0], et0_fao_evapotranspiration: [1] }
});
module.exports = { forecastAt };
