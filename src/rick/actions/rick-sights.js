/* What Rick sees and does in the other tabs: the weather of any place, the cities, the theme, messages, agents and
   GitHub. What only looks goes to the AI, except for the text of messages, which the island itself reads aloud. */

const isOff = what => ({ problem: `${what} is turned off in the island, and only the user can turn it on` });

/* ---------- the weather ---------- */
const skyWord = (code, isDay) => sky(code, isDay)[1];
const placeTold = city => city.key === HERE ? 'where the user is' : [city.name, city.region].filter(Boolean).join(', ');
const hoursTold = data => Object.fromEntries(hoursAhead(data).map(({ hour, degrees, chance }) => [hour, `${deg(degrees)} ${chance ?? 0}%`]));
const daysTold = ({ daily: d }) => d.time.map((date, i) => ({ date, sky: skyWord(d.weather_code[i]), low: Math.round(d.temperature_2m_min[i]), high: Math.round(d.temperature_2m_max[i]), rain_chance: d.precipitation_probability_max[i], uv: Math.round(d.uv_index_max[i] ?? 0), sunrise: clockIn(d.sunrise[i]), sunset: clockIn(d.sunset[i]) }));
function weatherTold(city, data, { air, more }) {
  const { current: c } = data, moon = more?.daily?.moon_phase?.[0];
  return {
    place: placeTold(city), now: { degrees: Math.round(c.temperature_2m), feels_like: Math.round(c.apparent_temperature), sky: skyWord(c.weather_code, c.is_day), humidity_percent: c.relative_humidity_2m, wind_kmh: Math.round(c.wind_speed_10m) },
    degrees_and_rain_chance_by_hour: hoursTold(data), days: daysTold(data),
    air_quality: air?.us_aqi == null ? null : { us_aqi: Math.round(air.us_aqi), means: airWord(air.us_aqi) }, moon: moon == null ? null : moonName(moon)
  };
}
async function lookAtPlace({ name }) {
  if (!forecastOn()) return isOff('the weather');
  const city = await placeAsked(name);
  if (!city) return { problem: `no place called ${name} was found` };
  const [data, details] = await Promise.all([forecastOf(city), detailsOf(city)]);
  return data ? weatherTold(city, data, details) : { problem: 'the forecast could not be read now' };
}

/* ---------- messages, agents and GitHub ---------- */
const MOST_SEEN = 15;
const AGENT_STATES = { asking: 'waits for the user', working: 'working', silent: 'no news for a while', ready: 'finished' };
async function lookAtAgents() {
  if (!agentsOn()) return isOff('the agents tab');
  await readAgents();
  const sessions = await Promise.all(sessionsByNeed().slice(0, MOST_SEEN).map(async session => ({ agent: session.agent, state: AGENT_STATES[agentMood(session)], project: session.project, branch: await branchNow(session) })));
  return { limits: limitsKnown().map(({ agent, name, left, note }) => ({ agent, limit: name, percent_left: left, note })), conversations: sessions, followed: followedAgents() };
}
function lookAtGithub() {
  if (!githubOn()) return isOff('GitHub');
  if (!github || github.error) return { problem: 'GitHub could not be read now' };
  const told = item => ({ number: numberOf(item), repository: item.repository, title: item.title });
  return {
    pull_requests: github.mine.slice(0, MOST_SEEN).map(pull => ({ ...told(pull), state: pullWords(pull), may_rerun: offersRerun(pull) })), waiting_for_review: github.waiting.slice(0, MOST_SEEN).map(pull => ({ ...told(pull), author: pull.author })),
    notifications: github.inbox.slice(0, MOST_SEEN).map(entry => ({ id: entry.id, ...told(entry), reason: entry.reason }))
  };
}
Object.assign(RICK_LOOKS, {
  'weather.look': lookAtPlace, 'agents.look': lookAtAgents, 'github.look': lookAtGithub,
  'messages.look': () => chatsOn() ? sendersHeard().slice(0, MOST_SEEN).map(({ sender, app, n }) => ({ first_name: firstName(sender), app: BRAND_NAMES[app], messages: n })) : isOff('reading messages')
});

/* ---------- the cities ---------- */
/* what the user hears when it cannot be done, and the AI too */
const citiesBefore = () => { const { city, cities, withhere } = cfg, seen = S.city; return () => { Object.assign(cfg, { city, cities, withhere }); S.city = seen; store('cfg', cfg); useMainForecast(); loadWeather() } };
async function placeToKeep(name) {
  const saved = savedPlace(name);
  if (saved) return saved;
  const city = await findPlace(name);
  if (!city) throw new CannotDo(tr('rick.no_place', { place: name }));
  if (!hasRoom() && !savedCities().some(other => cityKey(other) === city.key)) throw new CannotDo(tr('rick.cities_full', { n: MOST_CITIES }));
  return city;
}
const keepPlace = ({ name, lat, lon }) => addCity({ name, latitude: lat, longitude: lon });

/* ---------- GitHub ---------- */
/* why the one that was named cannot be taken, or nothing */
const oneOnGithub = among => input => {
  const { length } = githubNamed(input, among?.());
  return !githubOn() ? tr('hunch.github_off') : length === 1 ? '' : tr(length ? 'rick.github_which' : 'rick.github_none', { number: input.number });
};
const githubSays = (key, among) => input => [githubNamed(input, among?.()).map(githubTitle)[0] ?? 'GitHub', tr(key)];
const minePulls = () => github?.mine ?? [], entryNamed = ({ id }) => github?.inbox?.find(entry => entry.id === id);
const sessionNamed = ({ agent, project }) => sessionsByNeed().filter(session => session.agent === agent && (!project || plainWord(session.project).includes(plainWord(project)))).sort((a, b) => b.seenAt - a.seenAt)[0];

Object.assign(ISLAND_ACTIONS, {
  'city.add': {
    level: 1, icon: 'mappin', needs: 'weather', says: ({ name }) => [name, tr('rick.city_added')],
    async run({ name }) { const city = await placeToKeep(name), undo = citiesBefore(); keepPlace(city); loadWeather(); return undo }
  },
  'city.main': {
    level: 1, icon: 'star', needs: 'weather', says: ({ name }) => [name, tr('rick.city_main')],
    async run({ name }) { const city = await placeToKeep(name), undo = citiesBefore(); keepPlace(city); A.maincity(city.key); loadWeather(); return undo }
  },
  'city.remove': {
    level: 1, icon: 'mappin', needs: 'weather', says: ({ name }) => [name, tr('rick.city_removed')],
    blocked: ({ name }) => { const city = savedPlace(name); return !city ? tr('rick.no_city_saved', { place: name }) : isMain(city) ? tr('rick.city_is_main') : '' },
    run({ name }) { const undo = citiesBefore(); A.dropcity(savedPlace(name).key); return undo }
  },
  'theme.set': {
    level: 1, icon: 'eye', says: ({ theme }) => [tr('hunch.theme'), themeName(theme)],
    run({ theme }) { const { follow, accfrom } = cfg, key = themeKey(), before = cfg[key]; A.theme(theme); return () => { Object.assign(cfg, { [key]: before, follow, accfrom }); apply() } }
  },
  /* the island says it in his place (`ownWords`), so the AI never has the text */
  'messages.read': {
    level: 1, icon: 'chat', isSilent: true, says: ({ name }) => [tr('tab.msgs'), name ?? ''], // The ones of somebody else are never read in place of the ones that were asked for.
    blocked: ({ name }) => !chatsOn() ? tr('hunch.messages_off') : !heardChats().length ? tr('chat.empty') : name && !messagesFrom(name).length ? tr('rick.no_message_from', { name }) : '',
    run({ name }) { rickTalk.ownWords = messagesAloud(name ? messagesFrom(name) : newestMessages()); return null }
  },
  'agent.open': {
    level: 1, icon: 'agent', needs: 'claude', blocked: input => sessionNamed(input) ? '' : tr('rick.no_agent_talk', { agent: BRAND_NAMES[input.agent] }), says: input => [BRAND_NAMES[input.agent], tr('rick.open')],
    run(input) { A.agents(); S.agentId = sessionNamed(input).id; return null }
  },
  'github.open': { level: 1, icon: 'pull', blocked: oneOnGithub(), says: githubSays('rick.open'), run(input) { invoke('github_open', { address: githubNamed(input)[0].url }); return null } },
  'github.read': {
    level: 1, icon: 'ok', blocked: input => entryNamed(input) ? '' : goneText(), says: input => [entryNamed(input)?.title ?? goneText(), tr('github.mark_read')],
    async run({ id }) { await A.markread(id); if (entryNamed({ id })) throw new CannotDo(tr('hunch.github_failed')); return null }
  },
  'github.rerun': {
    level: 1, icon: 'redo', blocked: input => oneOnGithub(minePulls)(input) || (offersRerun(githubNamed(input, minePulls())[0]) ? '' : tr('rick.nothing_to_rerun')), says: githubSays('github.rerun', minePulls),
    async run(input) { const [{ url }] = githubNamed(input, minePulls()); await rerunChecks(url); if (reruns.get(url) === 'failed') throw new CannotDo(tr('github.rerun_refused')); return null }
  }
});
