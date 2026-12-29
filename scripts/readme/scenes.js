/* What is on the island in each picture of the README, in the names the interface itself uses. All of it is made up. */

const COVER = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#1c2b4a"/><circle cx="100" cy="92" r="46" fill="#ffb56b"/><path d="M0 128q50-26 100 0t100 0v72H0z" fill="#e0675a"/><path d="M0 154q50-22 100 0t100 0v46H0z" fill="#8c3b5e"/></svg>').toString('base64');

/* once, when the page opens */
const PREPARED = `
  var demoGB = 1073741824, demoMB = 1048576, demoCities = [['Lisbon', 38.7], ['Tokyo', 35.7], ['Chicago', 41.9], ['Cape Town', -33.9], ['Recife', -8.1], ['Paris', 48.9], ['Reykjavik', 64.1]].map(([name, lat]) => ({ name, lat, lon: 0 }));
  Object.assign(cfg, { lang: 'en', shape: 'pill', pos: 'top', side: 'center', sound: false, remindsound: false, theme: 'dark', hidden: [], agents: ['codex', 'copilot'], github: true, forecast: true, ping: true, motion: 'native', city: demoCities[0], cities: demoCities, shortcuts: { open: null, talk: { mods: 9, code: 65, label: 'Alt + Win + A' } } });
  delete cfg.welcome;
  Object.assign(cfg.rick, { on: false, gestures: false, mode: 'auto', hunch: 'gemma', minds: [{ id: 'claude', on: true, model: '' }, { id: 'ollama', on: true, model: '' }, { id: 'codex', on: false, model: '' }, { id: 'copilot', on: false, model: '' }] });
  Object.assign(cfg.rick.voice, { minutes: 2, speaks: true, pace: 'normal', maker: 'pocket', voice: 'Alba' });
  var demoState = { cpu: 18, ram: 43, volume: 60, muted: false, output: 'Headphones', battery: null, charging: false, net_down: 2400000, net_up: 300000, bluetooth: [], apps: [], media: null, mic_app: null, cam_app: null, mic_muted: false, players: [], downloading: [], caps: false };
  var demoSong = () => { art = '${COVER}'; readTone(art); const media = { title: 'Paper Lanterns', artist: 'The Quiet Harbor', app: 'spotify', source: 'spotify', playing: true, position: 88, duration: 220 }; fire('state', { ...demoState, media }); heard(media) };
  var demoPull = (number, title, more = {}) => ({ url: 'https://github.com/acme/shop-web/pull/' + number, number, title, repository: 'acme/shop-web', author: 'maria', draft: false, conflicts: false, review: '', checks: { done: 0, total: 0, failed: 0, failed_runs: [] }, ...more });
  var demoChecks = (done, total, failed = 0) => ({ done, total, failed, failed_runs: failed ? [1] : [] });
  var demoGithub = { error: null, mine: [demoPull(128, 'New shopping cart', { checks: demoChecks(8, 8, 1) }), demoPull(131, 'Browse by category', { review: 'APPROVED', checks: demoChecks(8, 8) }), demoPull(133, 'Sign in with Google', { review: 'REVIEW_REQUIRED', checks: demoChecks(5, 8) })],
    waiting: [demoPull(342, 'Fix the shipping cost of large orders'), demoPull(87, 'Update dependencies', { author: 'leo', repository: 'acme/orders-api' })], inbox: [{ id: '1', at: 'a', reason: 'mention', title: 'Coupon is ignored on mobile', repository: 'acme/shop-web', url: 'https://github.com/' }] };
  var demoTalk = (id, agent, title, project, more) => Object.assign(sessionOf(id, agent), { title, project, seenAt: Date.now(), since: Date.now() - 480000, turn: 1, working: true, log: [], ...more });
  var demoStep = (tool, detail) => [{ kind: 'step', call: 'c1', tool, title: '', detail, state: 'run', output: '', files: [], turn: 1 }];
  values.githubage = () => 'now';
  /* the island with nothing going on */
  var demoCalm = () => {
    S.note = null; waiting = []; S.first = null; S.exp = null; S.tab = 'now'; S.sub = ''; S.choosing = false; rickEars = null; isRickTyped = false; S.wholeWeather = false; S.city = cityKey(demoCities[0]); agentSessions.clear(); timers = []; github = null; checkProgress.clear(); rickTalk = null; cfg.rick.on = false;
    usage = { limits: [{ label: 'Current session', percent: 37, reset: '' }] }; reminders.all().forEach(({ id }) => reminders.remove(id)); notes.all().forEach(({ id }) => notes.remove(id)); openNote = ''; sys = null; fire('state', demoState); S.note = null; waiting = [];
  };
  var demoTime = (days, hours, minutes = 0) => +new Date(2026, 11, 26 + days, hours, minutes);
  fire('hardware', { devices: [{ id: '1', name: 'Keychron K2', kind: 'input' }, { id: '2', name: 'Studio Mic', kind: 'microphone' }], controllers: [{ id: 'p', name: 'DualSense', battery: 85, level: null, charging: false }],
    drives: [{ letter: 'C:', name: 'Drive', place: 'internal', free: 406 * demoGB, total: 929 * demoGB }, { letter: 'D:', name: 'Games', place: 'internal', free: 184 * demoGB, total: 447 * demoGB }, { letter: 'E:', name: 'SanDisk Ultra', place: 'external', free: 3 * demoGB, total: 58 * demoGB, device: 'x' }] });
  fire('gpu', { name: 'RTX', usage: 34, temperature: 58, memory_used: 5.2 * demoGB, memory_total: 12 * demoGB }); fire('power', { plan: 'balanced', available: ['balanced', 'high'], removable: false });
  fire('brightness', [{ id: 1, name: 'Screen', percent: 70 }]); radios = { wifi: true, bluetooth: true, network: 'Home 5G' }; findings = answers.checkup;
  document.documentElement.style.background = 'transparent';
  document.head.append(Object.assign(document.createElement('style'), { textContent: '#isl{box-shadow:inset 0 0 0 1px rgb(255 255 255/.09)!important}#bub{display:none!important}.sr,.toast{display:none}' }));
  foldLater = () => {}; apply(); 0`;

const hub = (tab, more = '') => `S.exp = 'hub'; S.tab = '${tab}'; tellWhatIsShown(); ${more}`;
const someReminders = `newReminder({ title: 'Pay the car insurance', note: 'The bill is in the e-mail', level: 'urgent', at: demoTime(0, 10, 20) }); newReminder({ title: 'Water the plants', level: 'attention', at: demoTime(-1, 18), repeat: 'weekly' }); newReminder({ title: 'Print the tickets', at: demoTime(0, 23, 30), note: 'Two copies' }); newReminder({ title: 'Dentist', at: demoTime(2, 15) }); newReminder({ title: 'Buy a present' }); returnsAt.clear(); hushAlarm(); S.note = null; waiting = [];`;
const agentsAtWork = `demoTalk('a', 'claude', 'Add coupons to the checkout', 'shop-web', { asks: [{ ask: 9, agent: 'claude', tool: 'Bash', detail: 'npm test', project: 'shop-web', can_always: true, always: ['Bash(npm test)'], too_long: false, session: 'a' }] }); demoTalk('b', 'codex', 'Page the list of orders', 'orders-api'); demoTalk('c', 'copilot', 'Fix the sales chart', 'dashboard', { working: false, seenAt: Date.now() - 60000 });`;
const rickAnswers = (text, told, acts = '[]') => `cfg.rick.on = true; apply(); rickEars = null; rickTalk = { text: '${text}', stage: 'done', acts: ${acts}, ask: null, doneAt: Date.now(), told: { by: '', refused: false, fail: null, ...${told} } }; rickTalk.by = rickTalk.told.by; S.exp = 'rick';`;

/* by name: what puts it on the island, and how long it takes to settle when it is not at once */
const SCENES = {
  idle: '', music: 'demoSong();', timer: `addTimer(754, 'Tea');`, checking: `github = { ...demoGithub, mine: [demoGithub.mine[2]] }; followChecks(github.mine);`, working: `demoTalk('b', 'codex', 'Page the list', 'orders-api', { log: demoStep('Bash', 'cargo check') });`,
  player: `demoSong(); S.exp = 'music';`,
  now: hub('now', `newReminder({ title: 'Pay the gym', level: 'attention', at: demoTime(0, 10, 20) }); newReminder({ title: 'Take out the trash', at: demoTime(0, 23, 30) }); addTimer(1187, 'Tea'); S.exp = 'hub'; S.note = null; waiting = [];`),
  urgent: `var demoDue = newReminder({ title: 'Pay the car insurance', note: 'The bill is in the e-mail', level: 'urgent', at: demoTime(0, 10, 20) }).id; hushAlarm(); waiting = []; S.note = { k: 'remindurgent', ms: 0, data: { ids: [demoDue] } };`,
  reminders: hub('remind', someReminders + `reminderList = 'all';`),
  note: hub('notes', `openNote = notes.add({ text: '# Weekend trip\\nLeave **Friday** after lunch. [Map](https://www.openstreetmap.org)\\n\\n- [x] Book the hotel\\n- [x] Check the tires\\n- [ ] Pack the camera\\n- [ ] Download the playlist\\n\\n> Check-in from 3 pm', writtenAt: Date.now(), pinned: true }).id;`),
  stick: `S.note = { k: 'plugged', ms: 0, data: { devices: [{ id: 'x', name: 'SanDisk Ultra', kind: 'drive' }] } };`,
  summary: hub('sys', `sysPage = 'summary';`), devices: hub('sys', `sysPage = 'devices';`), internet: hub('sys', `sysPage = 'net'; speedTest = { phase: 'done', down: 487, up: 92.4 }; fire('ping', 31);`),
  footprint: hub('sys', `cfg.rick.on = true; sysPage = 'island'; footprintFolds.rick = true; footprintDisk = 742 * demoMB; fire('footprint', { total: 32 * demoGB, used: 13 * demoGB, card_memory: 0, parts: [{ role: 'screen', name: '', memory: 101 * demoMB, cpu: 0.4 }, { role: 'island', name: '', memory: 7 * demoMB, cpu: 0.1 }, { role: 'hearing', name: '', memory: 570 * demoMB, cpu: 0.4 }, { role: 'voice', name: '', memory: 290 * demoMB, cpu: 0 }, { role: 'mind', name: 'gemma', memory: 165 * demoMB, cpu: 0 }, { role: 'mind', name: 'claude', memory: 212 * demoMB, cpu: 0.2 }] });`),
  rain: `S.note = { k: 'rain', ms: 0, data: { p: 80, at: '16:00' } };`,
  weather: hub('weather', 'loadWeather(); lookAtWeather();'), forecast: hub('weather', `S.wholeWeather = true; S.city = cityKey(demoCities[1]); loadWeather(); lookAtWeather();`),
  welcome: `cfg.welcome = { step: 'use', starts: true }; S.exp = 'hub';`, categories: `delete cfg.welcome; ${hub('set', 'cfg.rick.on = true;')}`, look: hub('set', `S.sub = 'look';`),
  finished: `demoTalk('c', 'copilot', 'Fix the sales chart', 'dashboard', { working: false, log: [{ kind: 'say', text: 'The axis counted the current month twice. Fixed in chart.ts, and the build passed.', turn: 1 }] }); S.note = { k: 'agentdone', ms: 0, data: { agent: 'copilot', session: 'c', project: 'dashboard' } };`,
  agents: hub('claude', agentsAtWork), failing: `S.note = { k: 'cifailed', ms: 0, data: demoGithub.mine[0] };`, github: hub('github', 'github = demoGithub;'),
  ball: `cfg.rick.on = true; apply();`,
  hearing: `cfg.rick.on = true; apply(); S.exp = 'rick'; await openEars(); fire('rick-voice', { kind: 'ready', took: 1 }); fire('rick-voice', { kind: 'speaking' }); fire('rick-voice', { kind: 'loudness', loud: 0.7 }); S.exp = 'rick';`,
  thinking: `cfg.rick.on = true; rickTalk = { text: 'Remind me of the power bill tomorrow morning and turn the sound down', stage: 'thinking', by: 'claude', acts: [], ask: null, told: null, askedAt: Date.now() }; S.exp = 'rick';`,
  done: rickAnswers('Remind me of the power bill tomorrow morning and turn the sound down', `{ say: 'Done: I will remind you at 9, and the volume is at 20%.', by: 'claude' }`, `[{ icon: 'bell', what: 'Power bill', detail: 'Reminder for tomorrow, 9:00', undo() {} }, { icon: 'vol', what: 'Volume at 20%', detail: 'It was at 60%', undo() {} }]`),
  here: rickAnswers('How much is the island taking?', `{ say: tr('hunch.island_takes', { taken: tr('hunch.takes', { memory: '108 MB', effort: '0.5%' }) }) }`),
  asking: `cfg.rick.on = true; rickTalk = { text: 'Delete the old installers from my Downloads', stage: 'thinking', by: 'claude', acts: [], ask: null, told: null }; S.exp = 'rick'; fire('rick', { kind: 'ask', ticket: 9, details: { items: [{ name: 'file.delete', input: {}, facts: { items: [{ name: 'setup-2.1.exe', folder: 'Downloads', bytes: 84 * demoMB }, { name: 'setup-2.2.exe', folder: 'Downloads', bytes: 87 * demoMB }, { name: 'old-driver.zip', folder: 'Downloads', bytes: 230 * demoMB }] } }], is_deleting: true, has_read_outside: false, starts_in: 0 } });`,
  start: hub('set', `cfg.rick.on = true; S.sub = 'rick'; findMinds(); readRickVoice(); readSpeeches();`), minds: hub('set', `cfg.rick.on = true; S.sub = 'rickai'; findMinds(); readHunches();`), voices: hub('set', `cfg.rick.on = true; S.sub = 'rickspeak'; readSpeeches();`)
};
/* what changes slowly, in ms: the sky of another city, and the ball going to its place */
const SETTLES_LATER = { forecast: 5000, ball: 3000 };
module.exports = { PREPARED, SCENES, SETTLES_LATER };
