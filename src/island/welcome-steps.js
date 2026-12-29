/* What each step of the first use shows (welcome.js). The rows and switches are those of the settings. */

Object.assign(P, {
  code: '<path d="M8.500 7l-5 5 5 5M15.500 7l5 5-5 5"/>',
  poweron: '<path d="M12 3.500v8M7 6.500a7.500 7.500 0 1 0 10 0"/>',
  pointer: '<path d="M9 9l10 4-4.500 1.800L12.500 19zM5 5l1.800 1.800M9.500 3v2.500M3 9.500h2.500"/>',
  carry: '<path d="M12 3v18M3 12h18M9.500 5.500L12 3l2.500 2.500M9.500 18.500L12 21l2.500-2.500M5.500 9.500L3 12l2.500 2.500M18.500 9.500L21 12l-2.500 2.500"/>'
});
const welcomeTitle = (title, hint) => `<div class="welcome-title"><b>${tr(title)}</b><small>${tr(hint)}</small></div>`;
const welcomeSwitch = (symbol, name, isOn, act) => rowSaying(tr('welcome.' + name), tr(`welcome.${name}_hint`), switchFor(act, isOn, tr('welcome.' + name)), I(symbol));

/* by card: its symbol. The names are also the ones `cfg.welcome.use` keeps. */
const USES = { general: 'home', assistant: 'rick', coder: 'code' };
const useChoice = ([use, symbol]) => `<button class="choice" data-do="welcomeuse:${use}">${I(symbol)}<b>${tr('use.' + use)}</b><span>${tr(`use.${use}_hint`)}</span></button>`;
const shapeChoice = shape => `<button class="choice" data-do="set:shape=${shape}" aria-pressed="${cfg.shape === shape}"><i class="tiny-screen ${shape}"></i><b>${tr('settings.' + shape)}</b><span>${tr(`welcome.${shape}_hint`)}</span></button>`;

/* ---------- agents ---------- */
const foundAgents = () => ['codex', 'copilot'].filter(agent => findings[agent]);
const claudeFollowed = () => S.leavingClaude ? disconnectRow() : followRow('claude', !!S.hooksOn, S.hooksOn ? 'leaveclaude' : 'hooks:on') + connectHint();
function githubFollowed() {
  const missing = checkInstalled('github', cfg.github);
  if (missing) return checkRow(missing);
  return rowSaying('GitHub', tr('welcome.github_hint'), switchFor('githubswitch', cfg.github, 'GitHub'), brandLogo('github')) + (cfg.github && github?.error === 'login' ? checkRow(signedOut('github')) : '');
}
function agentsFound() {
  if (!findings) return `<div class="zone">${tr('check.checking')}</div>`;
  const rows = (findings.claude ? claudeFollowed() : '') + foundAgents().map(agent => followRow(agent, cfg.agents.includes(agent), 'follow:' + agent)).join('');
  return (rows || `<div class="zone">${tr('welcome.no_agents')}</div>`) + githubFollowed();
}

/* ---------- Rick ---------- */
/* said before the first request: who gets what is asked */
const whoGetsIt = id => foundMind(id)?.is_local ? tr('welcome.mind_local') : tr('welcome.mind_online', { maker: HELPERS[id]?.maker ?? mindName(id) });
function mindTried(id) {
  const step = nextStep(id), test = mindTests[id];
  if (step) return rowSaying(step.text, '', step.button);
  if (test?.isGoing) return rowSaying(tr('rick.testing'), '');
  return test?.fail ? rowSaying(tr('rick.fail_' + test.fail, { ai: mindName(id) }), '', fixButton(fix('mindtest:' + id, tr('rick.test')))) : '';
}
function mindPicked() {
  const inUse = mindsInUse()[0]?.id, choices = readyMinds().map(({ id }) => [id, mindName(id)]);
  return rowSaying(tr('rick.part_ai'), inUse ? whoGetsIt(inUse) : '', choices.length > 1 || !inUse ? choiceOf('welcomemind', choices, inUse) : `<small>${mindName(inUse)}</small>`) + (inUse ? mindTried(inUse) : '');
}
const rickVoiceRow = () => rickVoice && !rickVoice.is_here ? `<div class="card">${hearingRow()}</div>` : '';
/* optional, and only the recommended one: the other is in the settings */
function hunchOffered() {
  const [model] = hunches ?? [];
  if (!model) return '';
  return `<div class="card">${hunchRow(model, { name: tr('hunch.title'), about: tr('welcome.hunch_hint'), act: 'welcomehunch:' + model.id })}</div>`;
}
function rickOffered() {
  if (!mindsFound) return `<div class="zone">${tr('rick.looking')}</div>`;
  if (!readyMinds().length) return `<div class="zone">${tr('welcome.no_minds')}</div><button class="p flat" data-do="welcomeminds">${tr('welcome.see_minds')}</button>` + hunchOffered() + (usesHunch() ? rickVoiceRow() : '');
  return rowSaying(tr('rick.use'), tr('welcome.rick_hint'), switchFor('welcomerick', cfg.rick.on, tr('rick.use'))) + (cfg.rick.on ? mindPicked() + hunchOffered() + rickVoiceRow() : '');
}
const RICK_EXAMPLES = ['remind', 'volume', 'find'];
const rickPresented = () => `<div class="r welcome-rick">${orb()}<div class="g">${welcomeTitle('welcome.rick', 'welcome.rick_does')}</div></div><div class="welcome-says">${RICK_EXAMPLES.map(example => `<span>${tr('welcome.say_' + example)}</span>`).join('')}</div>`;

const rickInvited = () => `<div class="card">${rowSaying(tr('welcome.meet'), tr('welcome.meet_hint'), fixButton(fix('welcomemeet', tr('welcome.meet_go'))), I('rick'))}</div>`;

/* ---------- the steps ---------- */
const WELCOME_STEPS = {
  use: () => welcomeTitle('welcome.use', 'welcome.use_hint') + `<div class="choices uses">${Object.entries(USES).map(useChoice).join('')}</div>`,
  look: () => welcomeTitle('welcome.look', 'welcome.look_hint') + `<div class="choices">${['pill', 'notch'].map(shapeChoice).join('')}</div>` + placeRow() + firstThemes() + colorRow(),
  on: () => welcomeTitle('welcome.on', 'welcome.on_hint') + welcomeSwitch('poweron', 'starts', cfg.welcome.starts, 'welcomestarts')
    + welcomeSwitch('chat', 'messages', cfg.chats.on, 'chats') + (S.messagesBlocked ? `<button class="row" data-do="msgprivacy"><span class="g wrap">${tr('chat.blocked')}</span></button>` : '')
    + welcomeSwitch('cloud', 'weather', cfg.forecast, 'forecast') + (update.possible ? welcomeSwitch('update', 'updates', cfg.updates, 'updates') : ''),
  agents: () => welcomeTitle('welcome.agents', 'welcome.agents_hint') + agentsFound(),
  rick: () => rickPresented() + rickOffered(),
  ready: () => welcomeTitle('welcome.ready', 'welcome.ready_hint') + rowSaying(tr('welcome.click'), tr('gesture.click_does'), '', I('pointer'))
    + (shortcutWorks('open') ? rowSaying(tr('welcome.keys'), tr('welcome.keys_hint'), `<kbd>${esc(keysOf('open').label)}</kbd>`, I('keyboard')) : '')
    + rowSaying(tr('gesture.carry'), tr('gesture.carry_does'), '', I('carry')) + (meetsRick() || cfg.rick.on ? '' : rickInvited())
};
const welcomeButton = (act, name, look = 'quiet-act') => `<button class="${look}" data-do="${act}">${tr('welcome.' + name)}</button>`;
function welcomeEnds(step) {
  const steps = welcomeSteps(), at = steps.indexOf(step), skip = welcomeButton('welcomeend', 'skip');
  // The first step goes on by itself, with the answer.
  if (!at) return `<div class="r welcome-ends"><span class="g"></span>${skip}</div>`;
  const dots = `<span class="welcome-dots" role="img" aria-label="${tr('welcome.step', { at: at + 1, of: steps.length })}">${steps.map(other => `<i${other === step ? ' class="on"' : ''}></i>`).join('')}</span>`;
  return `<div class="r welcome-ends">${welcomeButton('welcomego:-1', 'back')}${dots}${step === 'ready' ? welcomeButton('welcomeend', 'start', 'p a fix') : skip + welcomeButton('welcomego:1', 'next', 'p a fix')}</div>`;
}
function welcomeView() {
  // The agents' step is gone when they were turned off meanwhile.
  const step = welcomeSteps().includes(cfg.welcome.step) ? cfg.welcome.step : 'use';
  return `<div class="x welcome" style="--w:500px"><div class="pane">${WELCOME_STEPS[step]()}</div>${welcomeEnds(step)}</div>`;
}
const welcomeAgainRow = () => `<button class="row" data-do="welcomeagain"><span class="g">${tr('welcome.again')}</span>${I('more')}</button>`;
