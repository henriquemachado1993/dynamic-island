/* What Rick looks at to answer a question. It goes to the AI, so each one brings only what its name says. */

const MOST_FOUND = 20, LONGEST_FOUND = 600;
const localTime = time => { const date = new Date(time); return `${date.getFullYear()}-${p2(date.getMonth() + 1)}-${p2(date.getDate())}T${p2(date.getHours())}:${p2(date.getMinutes())}` };
/* small models get weekdays wrong, so the days ahead are given to them */
const DAYS_TOLD = 7;
function nowForRick(now = Date.now()) {
  const weekday = date => date.toLocaleDateString('en-US', { weekday: 'long' }), ahead = Array.from({ length: DAYS_TOLD }, (_, i) => addDays(now, i + 1));
  return `${localTime(now)}, ${weekday(new Date(now))}. Next days: ${ahead.map(date => `${weekday(date)} ${localTime(date).slice(0, 10)}`).join(', ')}`;
}
const RICK_LOOKS = {
  'island.look': () => ({
    timers: timers.map(timer => ({ name: nameOf(timer), seconds_left: Math.round(leftOf(timer)), is_running: !!timer.end })), stopwatch_seconds: watch ? Math.round(watchTime()) : null,
    weather: weather && { degrees: weather.current.temperature_2m, now: sky(weather.current.weather_code, weather.current.is_day)[1], rain_chance_by_hour: rainAhead() },
    battery_percent: sys?.battery ?? null, is_charging: !!sys?.charging, volume_percent: sys?.volume, is_muted: !!sys?.muted, is_microphone_muted: !!sys?.mic_muted, sound_output: sys?.output, cpu_percent: sys?.cpu, memory_percent: sys?.ram,
    brightness: screens.map(({ name, percent }) => ({ screen: name, percent })), keeps_awake: awake
  }),
  'reminders.list': () => reminders.all().filter(isPending).sort((a, b) => (dueTime(a) ?? Infinity) - (dueTime(b) ?? Infinity)).slice(0, MOST_FOUND)
    .map(reminder => ({ id: reminder.id, title: reminder.title, when: dueTime(reminder) ? localTime(dueTime(reminder)) : null, repeat: reminder.repeat, level: reminder.level })),
  'notes.search': ({ words }) => { const wanted = plainWord(words).split(/\s+/); return notes.all().filter(({ text }) => wanted.every(word => plainWord(text).includes(word))).slice(0, MOST_FOUND).map(({ id, text }) => ({ id, text: text.slice(0, LONGEST_FOUND) })) },
  'music.look': () => sys?.media ? { title: sys.media.title, artist: sys.media.artist, is_playing: sys.media.playing } : { is_playing: false }
};
/* the next hours, as { "16:00": 70 } */
const HOURS_AHEAD = 12;
function rainAhead(now = Date.now()) {
  const { time = [], precipitation_probability: chances = [] } = weather?.hourly ?? {};
  return Object.fromEntries(time.map((hour, i) => [hour, chances[i]]).filter(([hour, chance]) => chance != null && +new Date(hour) > now - 3600000).slice(0, HOURS_AHEAD).map(([hour, chance]) => [hour.slice(11), chance]));
}
