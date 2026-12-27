/* Runs in the page before the island does: the clock, Windows, the AIs and the internet it finds there are all made up. */

(() => {
  const start = +new Date(2026, 11, 26, 10, 24), opened = Date.now(), RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...given) { if (given.length) super(...given); else super(Date.now()) }
    static now() { return start + RealDate.now() - opened }
  };

  const mind = (id, models, more = {}) => ({ id, is_here: true, is_local: false, is_proven: true, needs_key: false, models, ...more });
  const voices = (names, kindOf) => names.map(name => ({ id: name, name, kind: kindOf(name) }));
  const pack = (language, megabytes, is_here) => ({ language, megabytes, is_here });
  window.answers = {
    autostart: true, rick_free_left: { is_on: false, seconds: null }, radios: { wifi: true, bluetooth: true, network: 'Home 5G' }, rick_listen: true, branch: null, shortcut: true, footprint_disk: 742 * 1048576, checkup: { installer: true, github: true, claude: true, codex: true, copilot: true, notifications_denied: false },
    rick_minds: [mind('claude', ['sonnet', 'opus', 'haiku']), mind('ollama', ['qwen3:8b'], { is_local: true }), mind('codex', ['gpt-6-luna']), mind('copilot', ['auto'])],
    rick_voice: { is_here: true, can_speak: true, speaks: ['en-US', 'pt-BR'], megabytes: 434 }, rick_hunch_models: [{ id: 'gemma', megabytes: 300, stays: 135, is_here: true }, { id: 'e5', megabytes: 295, stays: 111, is_here: false }],
    rick_speech: [
      { id: 'pocket', megabytes: 251, is_here: true, packs: [pack('pt', 126, false), pack('en', 125, true)], voices: voices(['Alba', 'Marius', 'Javert', 'Fantine'], name => /a$|e$/.test(name) ? 'f' : 'm') },
      { id: 'supertonic', megabytes: 145, is_here: false, packs: [], voices: voices(['F1', 'F2', 'M1', 'M2'], name => name[0].toLowerCase()) },
      { id: 'windows', megabytes: 0, is_here: true, packs: [], voices: voices(['Zira', 'Mark'], name => name === 'Zira' ? 'f' : 'm') }
    ]
  };
  const heard = {};
  /* what Windows would tell the island */
  window.fire = (event, payload) => (heard[event] ?? []).forEach(act => act({ payload }));
  /* no answer comes before every script of the page is there, as with Windows itself */
  const isLoaded = new Promise(resolve => addEventListener('load', resolve));
  const nothing = async () => null, own = new Proxy({}, { get: () => nothing });
  const made = {
    core: { invoke: async command => { await isLoaded; return window.answers[command] ?? null }, convertFileSrc: String },
    event: { listen: async (event, act) => { (heard[event] ??= []).push(act) }, emit: nothing },
    webview: { getCurrentWebview: () => own }, webviewWindow: { getCurrentWebviewWindow: () => own }, app: { getVersion: async () => { await isLoaded; return '' } }
  };
  Object.defineProperty(window, '__TAURI__', { get: () => made, set() {} });

  /* by latitude: the clock of the place, now, and each of the 10 days */
  const CLOUDY = [1, 0, 61, 2, 0, 3, 1, 61, 2, 0];
  const PLACES = { 38.7: { offset: 0, degrees: 22, code: 2 }, 35.7: { offset: 9, degrees: 18, code: 1, rises: '06:10', sets: '19:25' }, 41.9: { offset: -6, degrees: -3, code: 71 }, [-33.9]: { offset: 2, degrees: 31, code: 0, sets: '20:10' }, [-8.1]: { offset: -3, degrees: 29, code: 61 }, 48.9: { offset: 1, degrees: 8, code: 3 }, 64.1: { offset: 0, degrees: 1, code: 73 } };
  const localHour = (offset, more = 0) => new Date(Date.UTC(2026, 11, 26, 10 + offset + more)).toISOString().slice(0, 13) + ':00';
  const localDay = (offset, more = 0) => new Date(Date.UTC(2026, 11, 26 + more, 10 + offset)).toISOString().slice(0, 10);
  const swing = i => [0, 1, 2, 3, 3, 2, 1, 0, -2, -3, -4, -4][i];
  function forecastOf({ offset, degrees, code, rises = '07:40', sets = '17:20' }) {
    const hours = Array.from({ length: 12 }, (_, i) => localHour(offset, i)), days = Array.from({ length: 10 }, (_, i) => localDay(offset, i));
    const isLight = hour => +(hour.slice(11) >= rises && hour.slice(11) <= sets), chance = [0, 0, 0, 0, 10, 35, 80, 70, 50, 20, 5, 0];
    return {
      utc_offset_seconds: new Date(start).getTimezoneOffset() * -60 + offset * 3600,
      current: { temperature_2m: degrees, apparent_temperature: degrees + 1, weather_code: code, relative_humidity_2m: 58, wind_speed_10m: 11, cloud_cover: [0, 25, 45, 95][Math.min(code, 3)], is_day: isLight(hours[0]) },
      hourly: { time: hours, temperature_2m: hours.map((_, i) => degrees + swing(i)), precipitation_probability: chance, weather_code: chance.map((share, i) => share > 40 ? 61 : [code, 1, 0, 1][i % 4]), wind_speed_10m: hours.map((_, i) => 11 + swing(i)), is_day: hours.map(isLight) },
      daily: { time: days, weather_code: days.map((_, i) => i ? CLOUDY[i] : code), temperature_2m_max: days.map((_, i) => degrees + 3 + swing(i)), temperature_2m_min: days.map((_, i) => degrees - 6 + swing(9 - i) / 2), precipitation_probability_max: days.map((_, i) => [80, 0, 60, 20, 0, 10, 0, 85, 30, 0][i]), precipitation_sum: days.map(() => 1), uv_index_max: days.map(() => 6), sunrise: days.map(day => `${day}T${rises}`), sunset: days.map(day => `${day}T${sets}`), moon_phase: [0.55], moonrise: [`${days[0]}T19:10`], moonset: [`${days[0]}T08:30`] }
    };
  }
  window.fetch = async address => {
    const url = new URL(address), places = (url.searchParams.get('latitude') ?? '').split(',').map(at => forecastOf(PLACES[at] ?? PLACES[38.7]));
    const found = /air-quality/.test(url.host) ? { current: { us_aqi: 42, pm2_5: 9, pm10: 17, ozone: 61, nitrogen_dioxide: 12 } } : places.length > 1 ? places : places[0];
    return { ok: true, json: async () => found };
  };
})();
