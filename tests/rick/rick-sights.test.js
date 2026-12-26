const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');
const { forecastAt } = require('../weather/sample-forecast.js');

const plain = value => JSON.parse(JSON.stringify(value));
const NOW = Date.UTC(2026, 11, 25, 3, 30), recife = { name: 'Recife', lat: -8, lon: -34.9 };
const tokyo = { name: 'Tóquio', latitude: 35.7, longitude: 139.7, admin1: 'Tóquio', country: 'Japão', country_code: 'JP' };
const pull = (number, more = {}) => ({ number, repository: 'me/shop', title: 'Fix <it>', url: 'https://github.com/me/shop/pull/' + number, author: 'bia', draft: false, conflicts: false, review: '', checks: { total: 1, done: 1, failed: 0, failed_runs: [] }, ...more });
const session = (id, agent, project, seenAt, working = false) => ({ id, agent, project, seenAt, working, asks: [], folder: '', log: [] });

function load({ found = [tokyo], chats = [], github = null, sessions = [], cfg: more = {} } = {}) {
  const sent = [], known = {
    Date: class extends Date { static now() { return NOW } }, cfg: { forecast: true, hidden: [], city: recife, cities: [recife], chats: { on: true, muted: [] }, github: true, agents: ['codex'], rick: {}, theme: 'dark', ...more }, sent,
    P: {}, SUB: {}, S: {}, A: { agents() { known.S.exp = 'agent' }, run() {} }, H: {}, N: {}, V: {}, TABS: [], TAB_BADGES: {}, TAB_WIDTHS: {}, SWITCHED: {}, LEAVE_PAGE: {}, TAB_SHOWN: {}, waiting: [], values: {}, summary: {}, weather: null, WHITE: [1, 1, 1], sys: { battery: 80 }, screens: [], timers: [], watch: null, awake: false, radios: { wifi: true, bluetooth: false }, rickTalk: {}, usage: { limits: [] },
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: String, I: String, dateText: String, locale: () => 'pt-BR', languageInUse: () => 'pt', p2: n => String(n).padStart(2, '0'), load: (name, usual) => usual, plainWord: word => word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''),
    draw() {}, typeIn() {}, store() {}, allowed: () => false, setInterval() {}, setTimeout() {}, listen() {}, AbortSignal, T_: { core: { invoke: async () => ({}) } }, collection: () => ({ all: () => [] }), BRAND_NAMES: { whatsapp: 'WhatsApp', codex: 'Codex', claude: 'Claude' },
    heardChats: () => chats, seenMessages: new Set(), agentSessions: new Map(sessions.map(one => [one.id, one])), byNeed: () => 0, agentMood: ({ working }) => working ? 'working' : 'ready', followedAgents: () => ['codex'], forgetOldSessions() {}, readPlanLimits: async () => {}, branchOf: () => ({ name: 'main' }), limitsOf: () => [{ name: 'Week', left: 40, note: 'renews tomorrow' }],
    themeKey: () => 'theme', themeName: String, apply() {}, missing: () => () => '', lowerFirst: String, invoke: async (command, given) => { sent.push([command, given]); return true },
    fetch: async url => { sent.push(['fetch', url]); return { ok: true, json: async () => /geocoding/.test(url) ? { results: found } : { ...forecastAt({ degrees: 10 }), utc_offset_seconds: 9 * 3600 } } }
  };
  const loaded = loadScripts(['modules.js', 'weather.js', 'weather-cities.js', 'weather-details.js', 'color-math.js', 'sky-colors.js', 'weather-page.js', 'weather-ask.js', 'github-news.js', 'github.js', 'github-card.js', 'island-actions.js', 'rick-actions.js', 'rick-looks.js', 'do-for-rick.js', 'island-facts.js', 'rick-sights.js', 'hunch-answers.js'], known, ['HUNCH_ANSWERS', 'doForRick', 'checkForRick', 'RICK_LOOKS', 'hoursAhead', 'savedCities', 'setWeather: value => { weather = value }', 'setGithub: value => { github = value }', 'talk: () => rickTalk']);
  const answer = async (intent, words) => plain(await loaded.HUNCH_ANSWERS[intent](words));
  if (github) loaded.setGithub({ mine: [], waiting: [], inbox: [], ...github });
  const look = async (name, input = {}) => plain((await loaded.doForRick({ name, input }, [])).result);
  return { ...known, ...loaded, look, answer, cities: () => plain(loaded.savedCities().map(({ name }) => name)) };
}

test('the weather of any place comes with its name, and in the clock of the place', async () => {
  const { look, cities } = load(), told = await look('weather.look', { name: 'Tóquio' });
  assert.equal(told.place, 'Tóquio, Tóquio, Japão'); assert.equal(told.days.length, 10); assert.ok(told.air_quality === null && told.moon);
  assert.deepEqual(cities(), ['Recife'], 'looking adds nothing to the list');
  assert.equal((await look('weather.look')).place, 'Recife');
});

test('the hours ahead are the ones of the place, whatever this computer says', () => {
  const { hoursAhead } = load(), data = { ...forecastAt(), utc_offset_seconds: 9 * 3600 };
  // Half past three in the morning in Greenwich is past noon in Tokyo, and all of these hours are gone.
  assert.equal(hoursAhead(data).length, 0);
  assert.equal(hoursAhead({ ...data, utc_offset_seconds: 0 })[0].hour, '03:00');
});

test('the weather of now says of which city it is', async () => {
  const { look, setWeather } = load();
  setWeather(forecastAt({ degrees: 10 }));
  assert.equal((await look('island.look')).weather.place, 'Recife');
});

test('the radios are known, and no use of the processor that may be old', async () => {
  const now = await load().look('island.look');
  assert.deepEqual([now.is_wifi_on, now.is_bluetooth_on, 'cpu_percent' in now, 'memory_percent' in now], [true, false, false, false]);
});

test('a qualified name finds the right one, and one that does not exist says so', async () => {
  const texas = { ...tokyo, name: 'Paris', admin1: 'Texas', country: 'Estados Unidos' }, france = { ...texas, latitude: 48.9, admin1: 'Île-de-France', country: 'França' };
  assert.match((await load({ found: [france, texas] }).look('weather.look', { name: 'Paris, Texas' })).place, /Texas/);
  assert.match((await load({ found: [] }).look('weather.look', { name: 'Xyz' })).problem, /Xyz/);
  const { doForRick, cities } = load({ found: [] });
  assert.match((await doForRick({ name: 'city.add', input: { name: 'Xyz' } }, [])).error, /rick\.no_place Xyz/); assert.deepEqual(cities(), ['Recife']);
});

test('a city is added, made the main one and taken out, each with its undo', async () => {
  const { doForRick, checkForRick, cfg, cities } = load(), acts = [], act = (name, place) => doForRick({ name, input: { name: place } }, acts);
  await act('city.add', 'Tóquio'); assert.deepEqual(cities(), ['Recife', 'Tóquio']);
  acts.pop().undo(); assert.deepEqual(cities(), ['Recife']);
  await act('city.main', 'Tóquio'); assert.equal(cfg.city.name, 'Tóquio');
  assert.match(checkForRick({ name: 'city.remove', input: { name: 'toquio' } }), /city_is_main/);
  await act('city.remove', 'recife'); assert.deepEqual(cities(), ['Tóquio']);
  acts.at(-1).undo(); assert.deepEqual(cities(), ['Recife', 'Tóquio']);
});

test('the AI knows who wrote, by first name, and never what: the island reads it', async () => {
  const chats = [{ id: 1, sender: 'Ana Souza', app: 'whatsapp', text: 'the secret' }, { id: 2, sender: 'Bia Reis', app: 'whatsapp', text: 'other' }], island = load({ chats }), acts = [];
  assert.deepEqual(await island.look('messages.look'), [{ first_name: 'Bia', app: 'WhatsApp', messages: 1 }, { first_name: 'Ana', app: 'WhatsApp', messages: 1 }]);
  assert.deepEqual(plain(await island.doForRick({ name: 'messages.read', input: { name: 'Ana' } }, acts)), { result: 'done' });
  assert.equal(island.talk().ownWords, 'Ana: the secret'); assert.deepEqual(acts, []); assert.ok(island.seenMessages.has(1) && !island.seenMessages.has(2));
  assert.match(island.checkForRick({ name: 'messages.read', input: { name: 'Carla' } }), /no_message_from Carla/);
});

test('what is turned off is said to be off, and shows nothing', async () => {
  const off = load({ cfg: { chats: { on: false, muted: [] }, github: false, hidden: ['claude'], forecast: false }, chats: [{ id: 1, sender: 'Ana', app: 'whatsapp', text: 'x' }] });
  for (const name of ['weather.look', 'messages.look', 'agents.look', 'github.look']) assert.match((await off.look(name)).problem, /turned off/, name);
  assert.ok(off.checkForRick({ name: 'messages.read', input: {} }));
});

test('the agents are told by project and branch, and the newest conversation of one is opened', async () => {
  const { look, doForRick, S, checkForRick } = load({ sessions: [session('a', 'codex', 'shop', 1, true), session('b', 'codex', 'site', 2)] });
  const told = await look('agents.look');
  assert.deepEqual(told.limits, [{ agent: 'codex', limit: 'Week', percent_left: 40, note: 'renews tomorrow' }]);
  assert.deepEqual(told.conversations[0], { agent: 'codex', state: 'working', project: 'shop', branch: 'main' });
  await doForRick({ name: 'agent.open', input: { agent: 'codex' } }, []); assert.equal(S.agentId, 'b');
  await doForRick({ name: 'agent.open', input: { agent: 'codex', project: 'Shop' } }, []); assert.equal(S.agentId, 'a');
  assert.match(checkForRick({ name: 'agent.open', input: { agent: 'claude' } }), /no_agent_talk/);
});

test('only a pull request the island already has is opened, and only failed checks run again', async () => {
  const failing = pull(7, { checks: { total: 1, done: 1, failed: 1, failed_runs: [9] } }), twin = pull(133, { repository: 'me/other', url: 'https://github.com/me/other/pull/133' });
  const { look, doForRick, checkForRick, sent } = load({ github: { mine: [failing, pull(133), twin] } }), check = (name, input) => checkForRick({ name, input });
  assert.deepEqual((await look('github.look')).pull_requests.map(({ number, may_rerun }) => [number, may_rerun]), [[7, true], [133, false], [133, false]]);
  assert.match(check('github.open', { number: 1 }), /github_none/); assert.match(check('github.open', { number: 133 }), /github_which/); assert.equal(check('github.open', { number: 133, repository: 'other' }), '');
  assert.match(check('github.rerun', { number: 133, repository: 'other' }), /nothing_to_rerun/);
  await doForRick({ name: 'github.open', input: { number: 133, repository: 'other' } }, []); await doForRick({ name: 'github.rerun', input: { number: 7 } }, []);
  assert.deepEqual(plain(sent), [['github_open', { address: twin.url }], ['github_rerun', { repository: 'me/shop', runs: [9] }]]);
});

test('a notification is marked as read by its id', async () => {
  const entry = { id: '5', reason: 'mention', title: 'Look', repository: 'me/shop', url: 'https://github.com/me/shop/issues/3', at: '' }, { look, doForRick, checkForRick } = load({ github: { inbox: [entry] } });
  assert.equal((await look('github.look')).notifications[0].number, 3);
  assert.equal((await doForRick({ name: 'github.read', input: { id: '5' } }, [])).result, 'done');
  assert.ok(checkForRick({ name: 'github.read', input: { id: '5' } }));
});

test('a quick request answers about any city only when its name was said whole, and about one figure of today', async () => {
  const { answer } = load();
  assert.match(await answer('weather.look', 'vai chover em toquio amanha'), /weather_day Tóquio/i);
  assert.equal(await answer('weather.look', 'como esta o tempo em toqui'), null);
  assert.match(await answer('weather.look', 'como esta o uv'), /uv Recife 5/i);
  assert.match(await answer('weather.look', 'que horas o sol se poe'), /sun Recife 06:00 18:00/i);
  assert.equal(await answer('weather.look', 'como esta o uv amanha'), null);
});

test('a quick request says little and shows the rest, from the same facts the AI gets', async () => {
  const { answer } = load({ github: { mine: [pull(7, { checks: { total: 1, done: 1, failed: 1, failed_runs: [9] } })] }, sessions: [session('a', 'codex', 'shop', 1, true)] });
  const prs = await answer('github.look', ''), agents = await answer('agents.look', '');
  assert.match(prs.say, /hunch\.pulls 1 hunch\.pulls_failed 1$/); assert.deepEqual(prs.rows, [{ name: '#7 Fix <it>', value: 'github.failed_checks 1' }]);
  assert.match(agents.say, /hunch\.limit Codex Week 40/); assert.deepEqual(agents.rows.map(({ value }) => value), ['40% · renews tomorrow', 'shop · main · hunch.agent_working']);
});
