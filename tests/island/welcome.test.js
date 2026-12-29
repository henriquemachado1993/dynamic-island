const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const ANYTHING = () => '';
/* `saved`: what was in the settings, or null on a new computer */
function open(saved, { minds = [], isAuto = false, hunches = null, isSignedOut = false } = {}) {
  const asked = [], read = [], S = {}, cfg = { hidden: [], tabs: [], forecast: true, chats: { on: false }, agents: [], shape: 'pill', ...saved };
  cfg.rick = { on: false, minds: minds.map(({ id }) => ({ id, on: false })), ...saved?.rick };
  const A = { hub() { S.exp = 'hub'; S.tab = 'now' }, rickon() { cfg.rick.on = !cfg.rick.on } };
  const mindTests = {};
  A.mindtest = id => { read.push('test ' + id); mindTests[id] = { fail: isSignedOut ? 'signed_out' : null } };
  const known = {
    mindTests, nextStep: id => mindTests[id]?.fail ? { text: 'signed out', button: `[signin:${id}]` } : null, checkInstalled: (helper, isNeeded) => ({ state: isNeeded ? 'missing' : 'optional' }), checkRow: ({ state }) => `[github ${state}]`,
    cfg, S, A, asked, localStorage: saved ? { cfg: 'saved' } : {}, TABS: [['now', ''], ['claude', ''], ['github', ''], ['set', '']], NOTICES: [], P: {}, SUB: {}, PAGE_INSIDE: {}, V: { 'x-hub': () => 'the hub' }, HELPERS: { claude: { maker: 'Anthropic' }, codex: { maker: 'OpenAI' } },
    auto: isAuto, tr: (key, values) => key + (values?.maker ?? ''), esc: String, I: String, store() {}, draw() {}, switchAgents() {}, line: ANYTHING, back: ANYTHING, toggle: ANYTHING, placeRow: ANYTHING, colorRow: ANYTHING, firstThemes: ANYTHING, orb: ANYTHING, brandLogo: ANYTHING, hearingRow: () => '[voice]',
    invoke: async (name, { set }) => { asked.push([name, set]); return set },
    fix: (act, name) => ({ act, name }), fixButton: ({ act }) => `[${act}]`, rowSaying: (title, hint, control = '') => `${title} ${hint} ${control}\n`, switchFor: (act, isOn) => `[${act} ${!!isOn}]`, choiceOf: (act, options, chosen) => `[${act} ${options.map(([id]) => id)} ${chosen}]`,
    update: { possible: true }, shortcutWorks: () => true, keysOf: () => ({ label: 'Alt + Win + I' }), lookAround: () => read.push('programs'), githubOn: () => false, findMinds: () => read.push('minds'), readRickVoice: () => read.push('voice'), openRickPart: page => { S.sub = page },
    hunches, readHunches: () => read.push('hunches'), hunchRow: ({ id }, { act }) => `[suggests ${id} ${act}]`, usesHunch: () => cfg.rick.on && !!cfg.rick.hunch,
    rickVoice: { is_here: false }, findings: null, github: null, mindsFound: minds, mindUsable: () => true, needsTest: id => id === 'grok', mindName: String, foundMind: id => minds.find(mind => mind.id === id), saveRick: change => Object.assign(cfg.rick, change),
    mindsInUse: () => cfg.rick.minds.filter(({ on }) => on)
  };
  return { ...known, read, view: () => known.V['x-hub'](), ...loadScripts(['modules.js', 'welcome.js', 'welcome-steps.js'], known, ['askFirstUse', 'agentsOn', 'welcomeSteps', 'githubFollowed']) };
}
const goTo = (island, step) => { while (island.cfg.welcome.step !== step) island.A.welcomego(1) };
const settle = () => new Promise(resolve => setImmediate(resolve));

test('the introduction is only for who never opened the island', () => {
  const used = open({});
  used.askFirstUse();
  assert.equal(used.view(), 'the hub');
  assert.equal(used.S.exp, undefined);
  const fresh = open(null);
  fresh.askFirstUse();
  assert.equal(fresh.S.exp, 'hub');
  assert.ok(!fresh.agentsOn());
  assert.match(fresh.view(), /welcomeuse:general[\s\S]*welcomeuse:assistant[\s\S]*welcomeuse:coder/);
});

test('who left the old question unanswered gets the introduction', () => {
  assert.match(open({ welcome: true }).view(), /welcomeuse:general/);
});

test('each way of using the island has its own steps', () => {
  const stepsOf = kind => { const island = open(null); island.A.welcomeuse(kind); return [[...island.welcomeSteps()].join(' '), island.agentsOn()] };
  assert.deepEqual(stepsOf('general'), ['use look on ready', false]);
  assert.deepEqual(stepsOf('assistant'), ['use look on rick ready', false]);
  assert.deepEqual(stepsOf('coder'), ['use look on agents rick ready', true]);
});

test('in everyday use Rick is an invitation at the end, and accepting it shows his step', () => {
  const island = open(null, { minds: [{ id: 'claude' }] });
  island.A.welcomeuse('general'); goTo(island, 'ready');
  assert.match(island.view(), /\[welcomemeet\]/);
  island.A.welcomemeet();
  assert.match(island.view(), /welcome\.rick_does/);
  island.A.welcomego(1);
  assert.equal(island.cfg.welcome.step, 'ready');
  assert.doesNotMatch(island.view(), /welcomemeet/);
});

test('an introduction left halfway by the version before goes on with all its steps', () => {
  assert.deepEqual([...open({ welcome: { step: 'rick', starts: true }, hidden: ['claude', 'github'] }).welcomeSteps()], ['use', 'look', 'on', 'rick', 'ready']);
});

test('starting with Windows comes turned on, and is done only when going on from its step', async () => {
  const island = open(null);
  island.A.welcomeuse('general');
  goTo(island, 'on');
  assert.match(island.view(), /\[welcomestarts true\]/);
  assert.deepEqual(island.asked, []);
  island.A.welcomego(1); await settle();
  assert.deepEqual(island.asked, [['autostart', true]]);
});

test('starting with Windows is left alone when turned off, or when the introduction is skipped', async () => {
  const off = open(null), skipped = open(null);
  for (const island of [off, skipped]) { island.A.welcomeuse('general'); goTo(island, 'on') }
  off.A.welcomestarts(); off.A.welcomego(1);
  skipped.A.welcomeend(); await settle();
  assert.deepEqual([off.asked, skipped.asked], [[], []]);
  assert.equal(skipped.view(), 'the hub');
  assert.equal(skipped.S.exp, null);
});

test('closed in the middle, it goes on from the same step without opening by itself', () => {
  const island = open({ welcome: { step: 'rick', starts: true } });
  island.askFirstUse();
  assert.equal(island.S.exp, undefined);
  assert.deepEqual(island.read, ['minds', 'voice', 'hunches']);
  assert.match(island.view(), /welcome\.rick_does/);
});

test('Rick is turned on with one AI at a time, and says who gets the requests', () => {
  const island = open({ welcome: { step: 'rick', starts: true } }, { minds: [{ id: 'claude' }, { id: 'codex' }, { id: 'grok' }, { id: 'openai', needs_key: true }] });
  island.A.welcomerick();
  assert.match(island.view(), /mind_onlineAnthropic \[welcomemind claude,codex claude\][\s\S]*\[voice\]/);
  island.A.welcomemind('codex');
  assert.deepEqual([...island.mindsInUse().map(({ id }) => id)], ['codex']);
  assert.match(island.view(), /mind_onlineOpenAI/);
});

test('an AI in use before the introduction stays as the spare', () => {
  const island = open({ welcome: { step: 'rick', starts: true }, rick: { on: true, minds: [{ id: 'claude', on: true }, { id: 'codex', on: false }] } }, { minds: [{ id: 'claude' }, { id: 'codex' }] });
  island.A.welcomemind('claude'); island.A.welcomemind('codex');
  assert.deepEqual([...island.mindsInUse().map(({ id }) => id)], ['codex', 'claude']);
});

test('without an AI, Rick is not turned on there, and the options are in his settings', () => {
  const island = open({ welcome: { step: 'rick', starts: true } });
  assert.doesNotMatch(island.view(), /welcomerick/);
  island.A.welcomeminds();
  assert.equal(island.S.sub, 'rickai');
  assert.equal(island.view(), 'the hub');
});

test('the quick requests are suggested with and without an AI, and taking them turns Rick on', async () => {
  const hunches = [{ id: 'gemma' }, { id: 'e5' }], step = { welcome: { step: 'rick', starts: true } }, alone = open(step, { hunches }), withMind = open(step, { hunches, minds: [{ id: 'claude' }] });
  assert.match(alone.view(), /no_minds[\s\S]*\[suggests gemma welcomehunch:gemma\]/);
  assert.doesNotMatch(withMind.view(), /suggests/, 'first whether to use him');
  withMind.A.welcomerick(); assert.match(withMind.view(), /suggests gemma/); assert.doesNotMatch(withMind.view(), /suggests e5/);
  alone.A.hunchget = async id => { alone.cfg.rick.hunch = id };
  await alone.A.welcomehunch('gemma');
  assert.equal(alone.cfg.rick.on, true); assert.match(alone.view(), /\[voice\]/);
});

test('seen again, it shows how things are', () => {
  const island = open({}, { isAuto: true });
  island.A.welcomeagain();
  assert.equal(island.S.exp, 'hub');
  assert.equal(island.cfg.welcome.starts, true);
  assert.match(island.view(), /welcome\.use/);
});

test('the AI picked there is tried at once, and one that is signed out can sign in on the spot', () => {
  const step = { welcome: { step: 'rick', starts: true } }, minds = [{ id: 'claude' }, { id: 'codex' }], island = open(step, { minds, isSignedOut: true });
  island.A.welcomerick();
  assert.deepEqual(island.read, ['test claude']);
  assert.match(island.view(), /signed out[\s\S]*\[signin:claude\]/);
  island.A.welcomemind('codex'); island.A.welcomemind('claude');
  assert.deepEqual(island.read, ['test claude', 'test codex'], 'each only once');
  const fine = open(step, { minds });
  fine.A.welcomerick();
  assert.doesNotMatch(fine.view(), /signin/);
});

test('GitHub CLI is only offered to who did not turn GitHub on', () => {
  const step = { welcome: { step: 'agents', starts: true }, github: false }, island = open(step);
  assert.match(island.githubFollowed(), /github optional/);
  island.cfg.github = true;
  assert.match(island.githubFollowed(), /github missing/);
});
