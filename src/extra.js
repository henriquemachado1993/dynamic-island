/* Weather, focus tools, notes, calendar and quick actions. Extends the tables in app.js. */

/* ---------- weather (Open-Meteo, only after the user picks a city) ---------- */
Object.assign(P, {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  cloud: '<path d="M7 18.500a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 18.500z"/>',
  rain: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
  storm: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM13 15l-3 4h4l-3 4"/>',
  snow: '<path d="M7 15a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 15zM8 19h.01M12 21h.01M16 19h.01"/>',
  fog: '<path d="M4 9h16M6 13h12M4 17h16"/>',
  note: '<path d="M5 4h14v10l-6 6H5zM13 20v-6h6M8.500 8.500h7M8.500 12h4"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  tray: '<path d="M4 13l2.500-8h11L20 13v6H4zM4 13h5l1 2.500h4l1-2.500h5"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/>',
  shot: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16h.01M12 16h.01M15.500 16h.01"/>'
});

const TABS = [['now', 'home', 'Agora'], ['weather', 'cloud', 'Clima'], ['focus', 'timer', 'Foco'], ['notes', 'note', 'Notas'], ['claude', 'gauge', 'Limites do Claude'],
  ['shelf', 'tray', 'Bandeja'], ['clip', 'copy', 'Copiados'], ['sys', 'chart', 'Sistema'], ['set', 'gear', 'Ajustes']];

let weatherError = false, weatherAt = 0, rainWarned = '', places = null, query = '';
const sky = (code, day = 1) => code === 0 ? [day ? 'sun' : 'moon', 'Céu limpo'] : code <= 2 ? ['cloud', 'Poucas nuvens'] : code === 3 ? ['cloud', 'Nublado']
  : code <= 48 ? ['fog', 'Neblina'] : code <= 57 ? ['rain', 'Garoa'] : code <= 67 ? ['rain', 'Chuva'] : code <= 77 ? ['snow', 'Neve']
  : code <= 82 ? ['rain', 'Pancadas de chuva'] : code <= 86 ? ['snow', 'Neve'] : ['storm', 'Tempestade'];
const deg = n => Math.round(n) + '°';

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
async function loadWeather() {
  const city = cfg.city;
  if (!city) { weather = null; return }
  weatherAt = Date.now();
  try {
    const data = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&timezone=auto&forecast_days=5&forecast_hours=12`
      + '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,is_day'
      + '&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
    if (cfg.city !== city) return;
    weather = data; weatherError = false;
    // Rain likely within the next two hours: say so once.
    const h = data.hourly, i = h.precipitation_probability.slice(0, 3).findIndex(p => p >= 60);
    const day = new Date().toDateString();
    if (i >= 0 && data.current.weather_code < 51 && rainWarned !== day && allowed('rain')) {
      rainWarned = day; flash('rain', 9000, { p: h.precipitation_probability[i], at: h.time[i].slice(11) });
    }
  } catch { weatherError = true }
  draw();
}
async function searchCity(name) {
  query = name; places = 'loading'; draw();
  try {
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=4&language=pt&format=json&name=${encodeURIComponent(name)}`);
    places = data.results ?? [];
  } catch { places = 'error' }
  draw();
}

const search = () => `<input class="field" data-text="city" placeholder="Digite sua cidade e tecle Enter" value="${esc(query)}" autocomplete="off" aria-label="Cidade">`
  + (places === 'loading' ? '<div class="hint">Procurando...</div>' : places === 'error' ? '<div class="hint">Sem conexão. Tente de novo.</div>'
    : places ? places.length ? places.map((p, i) => `<button class="row" data-do="city:${i}"><span class="g">${esc([p.name, p.admin1, p.country].filter(Boolean).join(', '))}</span></button>`).join('') : '<div class="hint">Nenhuma cidade com esse nome.</div>'
      : '<div class="hint">A cidade é enviada ao Open-Meteo para buscar a previsão.</div>');

H.weather = () => {
  if (!cfg.city || S.picking) return search();
  if (!weather) return `<div class="zone">${weatherError ? 'Não consegui buscar o clima.' : 'Buscando o clima...'}</div><button class="row" data-do="wrefresh"><span class="g">Tentar de novo</span></button>`;
  const c = weather.current, h = weather.hourly, d = weather.daily, [icon, text] = sky(c.weather_code, c.is_day);
  return `<div class="r" style="padding:2px 6px"><span class="big">${deg(c.temperature_2m)}</span><div class="g"><b>${text}</b><small>Sensação ${deg(c.apparent_temperature)}, umidade ${Math.round(c.relative_humidity_2m)}%, vento ${Math.round(c.wind_speed_10m)} km/h</small></div><span class="wi">${I(icon)}</span></div>
    <div class="hours">${h.time.slice(0, 7).map((t, i) => `<div><small>${t.slice(11, 13)}h</small>${I(sky(h.weather_code[i], h.is_day[i])[0])}<b>${deg(h.temperature_2m[i])}</b><small class="wet">${h.precipitation_probability[i] >= 10 ? h.precipitation_probability[i] + '%' : '&nbsp;'}</small></div>`).join('')}</div>
    <div class="card">${d.time.map((t, i) => `<div class="row day"><span style="width:44px">${i ? new Date(t + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') : 'hoje'}</span>${I(sky(d.weather_code[i])[0])}<span class="g">${d.precipitation_probability_max[i] >= 10 ? `<small class="wet">${d.precipitation_probability_max[i]}% chuva</small>` : ''}</span><small>${deg(d.temperature_2m_min[i])}</small><b>${deg(d.temperature_2m_max[i])}</b></div>`).join('')}</div>
    <div class="foot"><button class="hint" data-do="pick">${esc(cfg.city.name)}, trocar</button><span class="hint">${weatherError ? 'Sem conexão. ' : ''}Open-Meteo.com</span></div>`;
};
N.rain = d => [I('rain'), 'Chuva a caminho', `${d.p}% de chance por volta das ${d.at}`];
Object.assign(A, {
  city(i) { const p = places[i]; cfg.city = { name: p.name, lat: p.latitude, lon: p.longitude }; store('cfg', cfg); places = null; query = ''; S.picking = false; weather = null; loadWeather() },
  pick() { S.picking = true }, wrefresh() { loadWeather() }
});

/* ---------- notes ---------- */
let notes = localStorage.notes ?? '';
H.notes = () => `<textarea class="field notes" data-text="notes" placeholder="Anote algo. Fica salvo neste computador." aria-label="Notas">${esc(notes)}</textarea>`;

/* ---------- calendar and quick actions, on the first tab ---------- */
let month = 0, showCal = false;
function calendar() {
  const today = new Date(), first = new Date(today.getFullYear(), today.getMonth() + month, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...'DSTQQSS'].map(d => `<i>${d}</i>`).concat(Array(first.getDay()).fill('<span></span>'));
  for (let d = 1; d <= days; d++) cells.push(`<span${!month && d === today.getDate() ? ' class="today"' : ''}>${d}</span>`);
  return `<div class="row cal"><div class="r"><button class="hint" data-do="month:-1" aria-label="Mês anterior">‹</button><b class="g">${first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</b><button class="hint" data-do="month:1" aria-label="Próximo mês">›</button></div><div class="days">${cells.join('')}</div></div>`;
}
let awake = false;
const actions = () => `<div class="quick">${[['run:screenshot', 'shot', 'Capturar'], ['run:lock', 'lock', 'Bloquear'], ['awake', 'eye', 'Manter ligado'], ['cmd:mic_mute', sys?.mic_muted ? 'micx' : 'mic', sys?.mic_muted ? 'Mic mudo' : 'Microfone'], ['run:calculator', 'calc', 'Calculadora']]
  .map(([d, i, l]) => `<button data-do="${d}" aria-pressed="${(d === 'awake' && awake) || (d === 'cmd:mic_mute' && !!sys?.mic_muted)}">${I(i)}${l}</button>`).join('')}</div>`;
Object.assign(A, {
  month(n) { month += +n }, cal() { showCal = !showCal; month = 0 },
  run(what) { invoke('action', { what }); close() },
  awake() { awake = !awake; control('awake', awake) }
});

/* ---------- system extras ---------- */
const speed = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB/s' : Math.round(n / 1024) + ' KB/s';
values.net = () => `↓ ${speed(sys?.net_down ?? 0)}   ↑ ${speed(sys?.net_up ?? 0)}`;
const sysBase = H.sys;
H.sys = () => sysBase() + `<div class="row">${I('down')}<span class="g">Rede</span><span class="num" data-t="net" style="white-space:pre"></span></div>`
  + (sys?.disk_total ? `<div class="row"><span class="k">Disco C:</span><div class="track"><i style="width:${Math.round(100 - sys.disk_free / sys.disk_total * 100)}%"></i></div><small>${Math.round(sys.disk_free / 1073741824)} GB livres</small></div>` : '') + bluetoothRows() + '</div>';

/* ---------- typing: the island only takes keyboard focus while a field is in use ---------- */
const typing = () => document.activeElement?.matches?.('[data-text]');
document.addEventListener('pointerdown', async e => {
  const field = e.target.closest('[data-text]');
  if (field) { await invoke('focusable', { on: true, back: false }); field.focus() }
});
document.addEventListener('focusout', e => { if (e.target.matches('[data-text]') && !S.keys) invoke('focusable', { on: false, back: false }) });
document.addEventListener('input', e => { if (e.target.dataset.text === 'notes') { notes = e.target.value; localStorage.notes = notes } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.target.blur?.(); close() }
  else if (e.key === 'Enter' && e.target.dataset.text === 'city' && e.target.value.trim()) { const v = e.target.value.trim(); e.target.blur(); searchCity(v) }
});

setInterval(() => { if (cfg.city && Date.now() - weatherAt > (weatherError ? 120000 : 900000)) loadWeather() }, 5000);
