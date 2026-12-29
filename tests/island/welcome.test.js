const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const ANYTHING = () => '';
/* `saved`: what was in the settings, or null on a new computer */
function open(saved, { minds = [], isAuto = false, hunches = null, isSignedOut = false, found = null, followed = [] } = {}) {
  const asked = [], read = [], S = {}, cfg = { hidden: [], tabs: [], forecast: true, chats: { on: false }, agents: [], shape: 'pill', ...structuredClone(saved) };
  cfg.rick = { on: false, minds: minds.map(({ id }) => ({ id, on: false })), ...saved?.rick };
  const A = { hub() { S.exp = 'hub'; S.tab = 'now' }, rickon() { cfg.rick.on = !cfg.rick.on } };
  const mindTests = {};
  A.mindtest = async id => { read.push('test ' + id); mindTests[id] = isSignedOut ? { fail: 'signed_out' } : { took: 900 }; if (!isSignedOut) passed.add(id) };
  A.follow = agent => { cfg.agents.push(agent) }; A.install = agent => { read.push('install ' + agent) };
  const passed = new Set(), isHere = id => minds.find(mind => mind.id === id)?.is_here !== false, WHEN_HELPED = [], HOLDS_OPEN = [];
  const known = {
    mindFailure: String, WHEN_HELPED, HOLDS_OPEN, openedFold: '', pastingKeyOf: '', FILE_AGENTS: ['codex', 'copilot', 'grok', 'antigravity'], BRAND_NAMES: {}, missingProgram: id => isHere(id) ? null : id, followedAgents: () => followed, helperDoing: ANYTHING, installFailed: () => false,
    inCard: String, fix: (act, name) => ({ act, name }), fixButton: ({ act }) => `[${act}]`, foldRow: (name, title, summary, inside) => `[fold ${name}]${inside()}`, keysSummary: ANYTHING, keyRows: () => '[key rows]', mindLogo: ANYTHING, followRow: (agent, isOn) => `[follow ${agent} ${isOn}]`, connectHint: ANYTHING, disconnectRow: ANYTHING, signedOut: ANYTHING,
    mindTests, nextStep: id => !isHere(id) ? { text: 'not installed', button: `[install:${id}]`, below: '' } : mindTests[id]?.fail ? { text: 'signed out', button: `[signin:${id}]`, below: '' } : null,
    checkInstalled: (helper, isNeeded) => ({ name: helper, state: isNeeded ? 'missing' : 'optional', confirm: { fix: { act: 'install:' + helper } } }), checkRow: ({ name, state, confirm }) => `[${name} ${state} ${confirm.fix.act}]`,
    cfg, S, A, asked, localStorage: saved ? { cfg: 'saved' } : {}, TABS: [['now', ''], ['claude', ''], ['github', ''], ['set', '']], NOTICES: [], P: {}, SUB: {}, PAGE_INSIDE: {}, V: { 'x-hub': () => 'the hub' }, HELPERS: { claude: { maker: 'Anthropic' }, codex: { maker: 'OpenAI' } },
    auto: isAuto, tr: (key, values) => key + (values?.maker ?? ''), esc: String, I: String, store() {}, draw() {}, switchAgents() {}, line: ANYTHING, back: ANYTHING, toggle: ANYTHING, placeRow: ANYTHING, colorRow: ANYTHING, firstThemes: ANYTHING, orb: ANYTHING, brandLogo: ANYTHING, hearingRow: () => '[voice]',
    invoke: async (name, { set }) => { asked.push([name, set]); return set },
    rowSaying: (title, hint, control = '') => `${title} ${hint} ${control}\n`, switchFor: (act, isOn) => `[${act} ${!!isOn}]`, choiceOf: (act, options, chosen) => `[${act} ${options.map(([id]) => id)} ${chosen}]`,
    update: { possible: true }, shortcutWorks: () => true, keysOf: () => ({ label: 'Alt + Win + I' }), lookAround: () => read.push('programs'), githubOn: () => false, findMinds: () => read.push('minds'), readRickVoice: () => read.push('voice'), openRickPart: page => { S.sub = page },
    hunches, readHunches: () => read.push('hunches'), hunchRow: ({ id }, { act }) => `[suggests ${id} ${act}]`, usesHunch: () => cfg.rick.on && !!cfg.rick.hunch,
    rickVoice: { is_here: false }, findings: found, github: null, mindsFound: minds.map(mind => ({ is_here: true, is_proven: mind.id !== 'grok' && !mind.needs_key, ...mind })), mindUsable: isHere, needsTest: id => (id === 'grok' || !!minds.find(mind => mind.id === id)?.needs_key) && !passed.has(id), mindName: String, foundMind: id => minds.find(mind => mind.id === id), saveRick: change => Object.assign(cfg.rick, change),
    mindsInUse: () => cfg.rick.minds.filter(({ on }) => on)
  };
  return { ...known, read, view: () => known.V['x-hub'](), ...loadScripts(['modules.js', 'welcome.js', 'welcome-steps.js', 'welcome-agents.js', 'welcome-mind.js'], known, ['askFirstUse', 'agentsOn', 'welcomeSteps', 'githubFollowed', 'paste: id => { pastingKeyOf = id; openedFold = "keys" }']) };
}
const goTo = (island, step) => { while (island.cfg.welcome.step !== step) island.A.welcomego(1) };
const RICK_STEP = { welcome: { step: 'rick', starts: true } };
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
  assert.deepEqual(island.read, ['programs', 'minds', 'voice', 'hunches']);
  assert.match(island.view(), /welcome\.rick_does/);
});

test('Rick is turned on by picking an AI, one at a time, and says who gets the requests', async () => {
  const island = open(RICK_STEP, { minds: [{ id: 'claude' }, { id: 'codex' }] });
  assert.match(island.view(), /\[welcomemind:claude\][\s\S]*\[welcomemind:codex\]/);
  assert.equal(island.cfg.rick.on, false);
  await island.A.welcomemind('claude');
  assert.equal(island.cfg.rick.on, true);
  assert.match(island.view(), /mind_onlineAnthropic[\s\S]*mind_works[\s\S]*\[voice\]/);
  island.A.welcomechange(); assert.match(island.view(), /\[welcomemind:codex\]/);
  await island.A.welcomemind('codex');
  assert.deepEqual([...island.mindsInUse().map(({ id }) => id)], ['codex']);
  assert.match(island.view(), /mind_onlineOpenAI/);
  island.A.welcomerick();
  assert.equal(island.cfg.rick.on, false);
  assert.match(island.view(), /\[welcomemind:claude\]/, 'turned off, he may be given an AI again');
});

test('an AI that is not installed is picked, installed and tried without leaving the step', async () => {
  const minds = [{ id: 'codex', is_here: false }], island = open(RICK_STEP, { minds });
  assert.match(island.view(), /mind_missingOpenAI \[welcomemind:codex\]/);
  await island.A.welcomemind('codex');
  assert.match(island.view(), /not installed[\s\S]*\[install:codex\]/);
  assert.deepEqual(island.read, [], 'nothing to try yet');
  minds[0].is_here = true; await island.A.mindtest('codex');
  assert.match(island.view(), /mind_works/);
  assert.ok(island.cfg.welcome, 'still in the introduction');
});

test('an AI that has to pass a test is turned on only when it does', async () => {
  const minds = [{ id: 'grok' }, { id: 'openai', needs_key: true, is_here: false }], fails = open(RICK_STEP, { minds, isSignedOut: true }), works = open(RICK_STEP, { minds });
  assert.match(works.view(), /\[fold untried\][\s\S]*\[welcomemind:grok\]/);
  assert.doesNotMatch(works.view(), /welcomemind:openai/, 'without its key');
  await fails.A.welcomemind('grok'); await works.A.welcomemind('grok');
  assert.deepEqual([fails, works].map(({ cfg, mindsInUse }) => cfg.rick.on && mindsInUse().length > 0), [false, true]);
});

test('the AI already followed to code comes first', () => {
  const island = open(RICK_STEP, { minds: [{ id: 'claude' }, { id: 'copilot', is_here: false }, { id: 'codex' }], followed: ['codex'] });
  assert.match(island.view(), /mind_followed \[welcomemind:codex\][\s\S]*welcomemind:claude[\s\S]*welcomemind:copilot/);
});

test('without winget, the key comes before the AIs that would have to be installed', () => {
  const minds = [{ id: 'claude', is_here: false }];
  assert.match(open(RICK_STEP, { minds, found: { installer: false } }).view(), /keys_instead[\s\S]*\[key rows\][\s\S]*welcomemind:claude/);
  assert.match(open(RICK_STEP, { minds, found: { installer: true } }).view(), /welcomemind:claude[\s\S]*\[fold keys\]/);
});

test('the island stays open while a key is fetched from the site, and only then', () => {
  const island = open(RICK_STEP), isHeld = () => island.HOLDS_OPEN.some(isFilling => isFilling());
  assert.equal(isHeld(), false);
  island.paste('openai'); assert.equal(isHeld(), true);
  island.A.welcomego(1); assert.equal(isHeld(), false);
});

test('changing the AI after the island was closed halfway leaves only the new one', async () => {
  const minds = [{ id: 'claude' }, { id: 'codex' }], before = open(RICK_STEP, { minds });
  await before.A.welcomemind('claude');
  const { welcome, rick } = JSON.parse(JSON.stringify(before.cfg)), after = open({ welcome, rick }, { minds });
  await after.A.welcomemind('codex');
  assert.deepEqual([...after.mindsInUse().map(({ id }) => id)], ['codex']);
});

test('an AI in use before the introduction stays as the spare', () => {
  const island = open({ ...RICK_STEP, rick: { on: true, minds: [{ id: 'claude', on: true }, { id: 'codex', on: false }] } }, { minds: [{ id: 'claude' }, { id: 'codex' }] });
  island.A.welcomemind('claude'); island.A.welcomemind('codex');
  assert.deepEqual([...island.mindsInUse().map(({ id }) => id)], ['codex', 'claude']);
});

test('the quick requests are suggested with and without an AI, and taking them turns Rick on', async () => {
  const hunches = [{ id: 'gemma' }, { id: 'e5' }], alone = open(RICK_STEP, { hunches }), withMind = open(RICK_STEP, { hunches, minds: [{ id: 'claude' }] });
  assert.match(alone.view(), /\[suggests gemma welcomehunch:gemma\]/);
  await withMind.A.welcomemind('claude'); assert.match(withMind.view(), /suggests gemma/); assert.doesNotMatch(withMind.view(), /suggests e5/);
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

test('the AI picked there is tried at once, and one that is signed out can sign in on the spot', async () => {
  const island = open(RICK_STEP, { minds: [{ id: 'claude' }, { id: 'codex' }], isSignedOut: true });
  await island.A.welcomemind('claude');
  assert.deepEqual(island.read, ['test claude']);
  assert.match(island.view(), /signed out[\s\S]*\[signin:claude\]/);
  await island.A.welcomemind('codex'); await island.A.welcomemind('claude');
  assert.deepEqual(island.read, ['test claude', 'test codex'], 'each only once');
});

test('agents are followed or installed there, and one installed there is followed', () => {
  const found = { claude: true }, island = open({ welcome: { step: 'agents', starts: true } }, { found });
  assert.match(island.view(), /\[follow claude false\][\s\S]*\[fold agents\][\s\S]*\[codex optional welcomeinstall:codex\]/);
  for (const agent of ['codex', 'claude']) { island.A.welcomeinstall(agent); island.WHEN_HELPED[0](agent, 'installing', true) }
  island.WHEN_HELPED[0]('copilot', 'installing', true);
  assert.deepEqual([...island.cfg.agents], ['codex'], 'Claude Code changes a file, so it has its own switch');
  island.A.welcomeinstall('grok'); island.WHEN_HELPED[0]('grok', 'installing', false);
  assert.deepEqual([...island.cfg.agents], ['codex']);
});

test('GitHub CLI is only offered to who did not turn GitHub on', () => {
  const step = { welcome: { step: 'agents', starts: true }, github: false }, island = open(step);
  assert.match(island.githubFollowed(), /github optional/);
  island.cfg.github = true;
  assert.match(island.githubFollowed(), /github missing/);
});
