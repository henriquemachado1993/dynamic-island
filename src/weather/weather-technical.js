/* The technical figures of the forecast, for who wants every one of them. They stay closed until asked for. */

/* what the service does not have for a place comes as null */
const amount = (value, unit, digits = 0) => value == null ? '–' : `${value.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })}${'°%'.includes(unit) ? '' : ' '}${unit}`;
/* the eight directions from north on, in the letters of the language */
const windLetters = () => tr('weather.compass').split(' ');
const windFrom = degrees => degrees == null ? '' : ' ' + windLetters()[Math.round(degrees / 45) % 8];
const hoursLong = seconds => seconds == null ? '–' : `${Math.floor(seconds / 3600)}h${p2(Math.floor(seconds / 60) % 60)}`;
const windAt = (c, height) => amount(c[`wind_speed_${height}`], 'km/h') + windFrom(c[`wind_direction_${height}`]);
const technicalGroups = ({ current: c, daily: d }) => [
  ['wind_up', ['80m', '120m', '180m'].map(height => [height.replace('m', ' m'), `${amount(c[`temperature_${height}`], '°')}, ${windAt(c, height)}`])],
  ['clouds_by_height', ['low', 'mid', 'high'].map(height => [tr('weather.clouds_' + height), amount(c['cloud_cover_' + height], '%')])],
  ['radiation', [
    ...[['global', c.shortwave_radiation], ['direct', c.direct_radiation], ['diffuse', c.diffuse_radiation], ['normal', c.direct_normal_irradiance], ['above', c.terrestrial_radiation]].map(([name, value]) => [tr('weather.radiation_' + name), amount(value, 'W/m²')]),
    [tr('weather.radiation_sum'), amount(d.shortwave_radiation_sum[0], 'MJ/m²', 1)], [tr('weather.uv_clear'), amount(c.uv_index_clear_sky, '', 1)],
    [tr('weather.sunshine'), hoursLong(d.sunshine_duration[0])], [tr('weather.daylight'), hoursLong(d.daylight_duration[0])]
  ]],
  ['atmosphere', [
    [tr('weather.surface_pressure'), amount(c.surface_pressure, 'hPa')], [tr('weather.cape'), amount(c.cape, 'J/kg')],
    [tr('weather.freezing_level'), amount(c.freezing_level_height, 'm')], [tr('weather.vapour_deficit'), amount(c.vapour_pressure_deficit, 'kPa', 1)]
  ]],
  ['soil', [
    ...[0, 6, 18, 54].map(depth => [tr('weather.soil_temperature', { depth }), amount(c[`soil_temperature_${depth}cm`], '°')]),
    ...['0_to_1', '1_to_3', '3_to_9', '9_to_27', '27_to_81'].map(depth => [tr('weather.soil_moisture', { depth: depth.replace('_to_', '–') }), amount(c[`soil_moisture_${depth}cm`], 'm³/m³', 2)])
  ]],
  ['water', [
    [tr('weather.rain_now'), amount(c.rain, 'mm', 1)], [tr('weather.showers_now'), amount(c.showers, 'mm', 1)], [tr('weather.snow_now'), amount(c.snowfall, 'cm', 1)], [tr('weather.snow_depth'), amount(c.snow_depth, 'm', 2)],
    [tr('weather.rain_day'), amount(d.rain_sum[0], 'mm', 1)], [tr('weather.showers_day'), amount(d.showers_sum[0], 'mm', 1)], [tr('weather.snow_day'), amount(d.snowfall_sum[0], 'cm', 1)],
    [tr('weather.wet_hours'), amount(d.precipitation_hours[0], 'h')], [tr('weather.evaporation'), amount(d.et0_fao_evapotranspiration[0], 'mm', 1)]
  ]]
];
const figures = rows => `<div class="weather-figures">${rows.map(([name, value]) => `<span>${name}</span><b>${value}</b>`).join('')}</div>`;
const levelRow = (c, level) => {
  const at = field => c[`${field}_${level}hPa`];
  return `<span>${level} hPa</span><span>${amount(at('geopotential_height'), 'm')}</span><span>${amount(at('temperature'), '°')}</span><span>${amount(at('dew_point'), '°')}</span><span>${amount(at('relative_humidity'), '%')}</span><span>${amount(at('cloud_cover'), '%')}</span><span>${amount(at('wind_speed'), 'km/h')}${windFrom(at('wind_direction'))}</span>`;
};
const levelTable = c => `<div class="weather-levels">${['level', 'height', 'temperature', 'dew_point', 'humidity', 'clouds', 'wind'].map(name => `<small>${tr('weather.' + name)}</small>`).join('')}${PRESSURE_LEVELS.map(level => levelRow(c, level)).join('')}</div>`;
function technicalCard(city) {
  const answer = S.technical && technicals.of(city.key);
  const inside = !S.technical ? '' : answer ? `<div class="weather-groups">${technicalGroups(answer).map(([name, rows]) => `<div><b>${tr('weather.' + name)}</b>${figures(rows)}</div>`).join('')}</div><b class="weather-levels-name">${tr('weather.pressure_levels')}</b>${levelTable(answer.current)}`
    : `<div class="hint">${tr(technicals.hasFailed(city.key) ? 'weather.failed' : 'weather.loading')}</div>`;
  return `<div class="card weather-tile full-row"><button class="weather-technical" data-do="technical" aria-expanded="${!!S.technical}">${tr('weather.technical')}${I('dn')}</button>${inside}</div>`;
}
