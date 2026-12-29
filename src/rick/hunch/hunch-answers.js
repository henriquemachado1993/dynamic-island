/* What the island answers by itself, with what it already has. Nothing here goes to any AI, not even what was found, such
   as who wrote and what. Each one returns the sentence, or { say, rows } when there is more to see than to hear, or null when
   the AI would answer better. */

const inOneList = items => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(items);
const MOST_LISTED = 4, MOST_SHOWN = 8;

/* ---------- time, battery, timers, music ---------- */
const timeAnswer = () => tr('hunch.time', { time: hm(), day: now({ weekday: 'long', day: 'numeric', month: 'long' }) });
const batteryAnswer = () => sys?.battery == null ? tr('hunch.no_battery') : tr(sys.charging ? 'hunch.battery_charging' : 'hunch.battery', { percent: sys.battery });
/* what is left is told as people do: three minutes, and not two and fifty nine seconds */
const lengthInWords = seconds => { const minutes = Math.ceil(Math.round(seconds) / 60); return seconds > 59 ? tr('hunch.minutes', { n: minutes }) : tr('hunch.seconds', { n: Math.max(0, Math.round(seconds)) }) };
const timersAnswer = () => timers.length ? inOneList(timers.slice(0, MOST_LISTED).map(timer => tr('hunch.timer', { name: nameOf(timer), time: lengthInWords(leftOf(timer)) }))) + '.' : tr('hunch.no_timer');
function musicAnswer() {
  if (!sys?.media?.title) return tr('rick.no_music');
  const { title, by } = mediaNames(sys.media);
  return isVideo(sys.media) ? tr('hunch.video', { title, by }) : tr('hunch.music', { title, artist: by || tr('hunch.someone') });
}

/* ---------- reminders ---------- */
function remindersAnswer() {
  const pending = reminders.all().filter(isPending).sort((a, b) => (dueTime(a) ?? Infinity) - (dueTime(b) ?? Infinity));
  if (!pending.length) return tr('hunch.no_reminder');
  const told = pending.slice(0, MOST_LISTED).map(reminder => dueTime(reminder) ? `${reminder.title}, ${lowerFirst(whenText(shownTime(reminder)))}` : reminder.title);
  return `${tr('hunch.reminders', { n: pending.length })} ${told.join('; ')}.`;
}

/* ---------- weather ---------- */
const DAY_WORDS = 'hoje|amanha|agora|domingo|sabado|segunda|terca|quarta|quinta|sexta|today|tomorrow|tonight|now|sunday|monday|tuesday|wednesday|thursday|friday|saturday';
const PLACE_NAMED = new RegExp(`\\b(?:em|in|no|na)\\s+(?!casa\\b|rua\\b|cidade\\b|praia\\b|the\\b|fim\\b|proxim|next\\b|(?:${DAY_WORDS})\\b|\\d)([a-z ]{3,}?)(?=\\s+(?:(?:n[ao]|on|de|this)\\s+)?(?:${DAY_WORDS})\\b|$)`);
/* which of the days of the forecast is asked for: 0 is today, in the place */
function dayAsked(words, dates) {
  if (/\b(?:amanha|tomorrow)\b/.test(words) && !/\bde manha\b/.test(words)) return 1;
  const isNamed = date => ['pt-BR', 'en-US'].some(language => new RegExp(`\\b${plainWord(new Date(date + 'T12:00').toLocaleDateString(language, { weekday: 'long' })).replace('-feira', '')}\\b`).test(words));
  return Math.max(0, dates.slice(0, 7).findIndex(isNamed));
}
/* One of the list, or one whose name is exactly what was said: a name half heard is for the AI. */
async function cityAsked(words) {
  const saved = shownCities().find(city => city.key !== HERE && ` ${words} `.includes(` ${plainWord(city.name)} `));
  if (saved) return saved;
  const named = words.match(PLACE_NAMED)?.[1].trim();
  if (!named) return shownCities().find(isMain);
  try { const found = await findPlace(named); return found && plainWord(found.name) === named ? found : null } catch (reason) { console.error('hunch place', reason); return null }
}
const RAIN_LIKELY = 40;
function rainHoursAnswer(place, data) {
  const wet = hoursAhead(data).filter(({ chance }) => chance >= RAIN_LIKELY);
  return wet.length ? tr('hunch.rain_hours', { place, hours: inOneList(wet.slice(0, MOST_LISTED).map(({ hour, chance }) => `${hour} (${chance}%)`)) }) : tr('hunch.no_rain_hours', { place });
}
/* a question about one figure of today: [the words of it, its answer] */
const WEATHER_FIGURES = [
  [/\buv\b|protetor solar|sunscreen/, (place, { daily: d }) => tr('hunch.uv', { place, uv: Math.round(d.uv_index_max[0] ?? 0), word: lowerFirst(uvWord(d.uv_index_max[0] ?? 0)) })],
  [/por do sol|sol (?:nasce|se poe)|nascer do sol|sunset|sunrise/, (place, { daily: d }) => tr('hunch.sun', { place, rises: clockIn(d.sunrise[0]), sets: clockIn(d.sunset[0]) })],
  [/\b(?:que horas|quando|what time|when)\b.*\b(?:chov\w*|chuva|rain\w*)\b/, rainHoursAnswer],
  [/qualidade do ar|poluicao|air quality|pollution/, (place, data, { air }) => air?.us_aqi == null ? null : tr('hunch.air', { place, value: Math.round(air.us_aqi), word: lowerFirst(airWord(air.us_aqi)) })],
  [/\blua\b|\bmoon\b/, (place, data, { more }) => more?.daily?.moon_phase?.[0] == null ? null : tr('hunch.moon', { phase: lowerFirst(moonName(more.daily.moon_phase[0])) })]
];
async function weatherAnswer(words) {
  if (!forecastOn()) return tr('weather.off');
  const city = await cityAsked(words);
  if (!city) return null;
  const data = await forecastOf(city);
  if (!data) return tr('weather.failed');
  const { current: c, daily: d } = data, day = dayAsked(words, d.time), place = city.key === HERE ? tr('hunch.here') : city.name, figure = WEATHER_FIGURES.find(([asks]) => asks.test(words))?.[1];
  // Those figures are only of today.
  if (figure) return day ? null : capital(figure(place, data, await detailsOf(city)));
  const told = { place, high: deg(d.temperature_2m_max[day]), low: deg(d.temperature_2m_min[day]), rain: d.precipitation_probability_max[day] ?? 0 };
  if (!day) return tr('hunch.weather_now', { ...told, degrees: deg(c.temperature_2m), sky: lowerFirst(sky(c.weather_code, c.is_day)[1]) });
  return capital(tr('hunch.weather_day', { ...told, day: dateText(new Date(d.time[day] + 'T12:00'), { weekday: 'long' }), sky: lowerFirst(sky(d.weather_code[day])[1]) }));
}
const capital = text => text && text[0].toUpperCase() + text.slice(1);

/* ---------- messages ---------- */
function messagesAnswer() {
  if (!chatsOn()) return tr('hunch.messages_off');
  const senders = sendersHeard();
  return senders.length ? inOneList(senders.slice(0, MOST_LISTED).map(({ sender, app, n }) => tr('hunch.message_from', { name: firstName(sender), app: BRAND_NAMES[app], n }))) + '.' : tr('chat.empty');
}
/* a name in the middle of the sentence that is of nobody who wrote */
const NAMES_SOMEONE = /(?<=\S\s)\p{Lu}\p{Ll}+/u;
function readMessagesAnswer(words, { text = '' } = {}) {
  if (!chatsOn()) return tr('hunch.messages_off');
  if (!heardChats().length) return tr('chat.empty');
  const found = messagesFrom(words);
  return found.length ? messagesAloud(found) : NAMES_SOMEONE.test(text) ? null : messagesAloud(newestMessages());
}

/* ---------- agents and GitHub ---------- */
const rowOf = (name, ...parts) => ({ name, value: parts.filter(Boolean).join(' · ') });
async function agentsAnswer() {
  if (!agentsOn()) return tr('hunch.agents_off');
  await readAgents();
  const limits = limitsKnown(), sessions = sessionsByNeed(), count = mood => sessions.filter(session => agentMood(session) === mood).length;
  const told = [...limits.slice(0, MOST_LISTED).map(({ agent, name, left }) => tr('hunch.limit', { agent: BRAND_NAMES[agent], name: lowerFirst(name), left })), ...['working', 'asking', 'ready'].filter(count).map(mood => tr('hunch.agents_' + mood, { n: count(mood) }))];
  if (!told.length) return tr('hunch.no_agents');
  const talks = await Promise.all(sessions.slice(0, MOST_SHOWN).map(async session => rowOf(BRAND_NAMES[session.agent], session.project, await branchNow(session), tr('hunch.agent_' + agentMood(session)))));
  return { say: told.join('. ') + '.', rows: [...limits.filter(({ note }) => note).map(({ agent, name, left, note }) => rowOf(`${BRAND_NAMES[agent]}, ${lowerFirst(name)}`, left + '%', note)), ...talks] };
}
function githubAnswer() {
  if (!githubOn()) return tr('hunch.github_off');
  if (!github || github.error) return tr('hunch.github_failed');
  const { mine, waiting: reviews, inbox } = github, failed = mine.filter(({ checks }) => checks.failed > 0);
  const say = [tr('hunch.pulls', { n: mine.length }), failed.length ? tr('hunch.pulls_failed', { n: failed.length }) : '', reviews.length ? tr('hunch.reviews', { n: reviews.length }) : '', inbox.length ? tr('hunch.inbox', { n: inbox.length }) : ''].filter(Boolean).join(' ');
  const rows = [...mine.map(pull => rowOf(githubTitle(pull), pullWords(pull))), ...reviews.map(pull => rowOf(githubTitle(pull), tr('hunch.review_of', { author: pull.author }))), ...inbox.map(entry => rowOf(githubTitle(entry), tr(REASON_TEXTS[entry.reason] ?? 'github.updated')))];
  return { say, rows: rows.slice(0, MOST_SHOWN) };
}

const HUNCH_ANSWERS = {
  'time.look': timeAnswer, 'battery.look': batteryAnswer, 'timer.look': timersAnswer, 'music.look': musicAnswer, 'reminders.list': remindersAnswer, 'weather.look': weatherAnswer,
  'messages.look': messagesAnswer, 'messages.read': readMessagesAnswer, 'agents.look': agentsAnswer, 'github.look': githubAnswer
};
