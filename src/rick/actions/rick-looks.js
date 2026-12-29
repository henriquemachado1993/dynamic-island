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
    timers: timers.map(timer => ({ id: String(timer.id), name: nameOf(timer), seconds_left: Math.round(leftOf(timer)), is_running: !!timer.end })), stopwatch_seconds: watch ? Math.round(watchTime()) : null,
    weather: weather && { place: placeTold(shownCities().find(isMain)), degrees: weather.current.temperature_2m, now: sky(weather.current.weather_code, weather.current.is_day)[1], rain_chance_by_hour: rainAhead() },
    battery_percent: sys?.battery ?? null, is_charging: !!sys?.charging, volume_percent: sys?.volume, is_muted: !!sys?.muted, is_microphone_muted: !!sys?.mic_muted, sound_output: sys?.output,
    brightness: screens.map(({ name, percent }) => ({ screen: name, percent })), keeps_awake: awake, is_wifi_on: radios?.wifi ?? null, is_bluetooth_on: radios?.bluetooth ?? null
  }),
  'reminders.list': ({ which }) => (which === 'done' ? reminders.all().filter(({ doneAt }) => doneAt).sort((a, b) => b.doneAt - a.doneAt) : reminders.all().filter(isPending).sort((a, b) => (dueTime(a) ?? Infinity) - (dueTime(b) ?? Infinity))).slice(0, MOST_FOUND)
    .map(reminder => ({ id: reminder.id, title: reminder.title, when: dueTime(reminder) ? localTime(shownTime(reminder)) : null, ...(reminder.lasts && { ends: localTime(endTime(reminder)) }), ...(reminder.early && { warns_minutes_before: reminder.early }), repeat: reminder.repeat, level: reminder.level })),
  'notes.search': ({ words = '' }) => { const wanted = plainWord(words).split(/\s+/); return notes.all().filter(({ text }) => wanted.every(word => plainWord(text).includes(word))).sort((a, b) => b.writtenAt - a.writtenAt).slice(0, MOST_FOUND).map(({ id, text, pinned }) => ({ id, text: text.slice(0, LONGEST_FOUND), is_pinned: !!pinned })) },
  'music.look': () => sys?.media ? { title: mediaNames(sys.media).title, [isVideo(sys.media) ? 'video_from' : 'artist']: mediaNames(sys.media).by, is_playing: sys.media.playing } : { is_playing: false }
};
/* the next hours, as { "16:00": 70 }, in the clock of the place and whatever the one of this computer says */
const rainAhead = now => Object.fromEntries(hoursAhead(weather, now).filter(({ chance }) => chance != null).map(({ hour, chance }) => [hour, chance]));
