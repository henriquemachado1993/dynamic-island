/* The first time the island opens: a short walk through what to choose, one step at a time. Each choice counts at once.
   What each step shows is in welcome-steps.js, with the agents in welcome-agents.js and the AI of Rick in welcome-mind.js. */

/* kept until it is finished or skipped: { step, starts, use, meets, mind, turnedOn }. `starts`: the island is to open with Windows.
   It comes turned on, so it is only done when the user goes on from the step where it can be seen. `use`: the card picked
   in the first step. `meets`: an everyday user asked to know Rick. `mind`: the AI picked for him, even if still missing. */
if (!localStorage.cfg) { cfg.welcome = { step: 'use', starts: true }; cfg.hidden = [...CODER_TABS] }
/* left by a version that only had the first question */
if (cfg.welcome === true) cfg.welcome = { step: 'use', starts: true };

/* in everyday use Rick is an invitation at the end, and not a step */
const meetsRick = () => cfg.welcome.use !== 'general' || !!cfg.welcome.meets;
const welcomeSteps = () => ['use', 'look', 'on', ...codes() ? ['agents'] : [], ...meetsRick() ? ['rick'] : [], 'ready'];
/* what a step shows that has to be asked for first */
const WELCOME_READS = {
  agents() { lookAround(); if (githubOn()) askGithub() },
  rick() { lookAround(); findMinds(); readRickVoice(); readHunches() }
};
function goToWelcomeStep(step) {
  cfg.welcome.step = step; store('cfg', cfg);
  S.confirming = openedFold = pastingKeyOf = ''; S.leavingClaude = S.changingMind = false;
  WELCOME_READS[step]?.();
}
async function startWithWindows(isWanted) {
  if (isWanted !== auto) auto = await invoke('autostart', { set: isWanted }) ?? auto;
  draw();
}
function endWelcome() { delete cfg.welcome; store('cfg', cfg) }

const hubView = V['x-hub'];
V['x-hub'] = () => cfg.welcome ? welcomeView() : hubView();
/* each step comes in like a page */
const pageOfNow = PAGE_INSIDE.now;
PAGE_INSIDE.now = () => cfg.welcome?.step ?? pageOfNow?.() ?? '';

Object.assign(A, {
  welcomeuse(kind) { showCoderTabs(kind === 'coder'); Object.assign(cfg.welcome, { use: kind, meets: false }); goToWelcomeStep('look') },
  welcomego(by) {
    const { step, starts } = cfg.welcome, steps = welcomeSteps();
    if (step === 'on' && +by > 0) startWithWindows(starts);
    goToWelcomeStep(steps[steps.indexOf(step) + +by]);
  },
  welcomestarts() { cfg.welcome.starts = !cfg.welcome.starts; store('cfg', cfg) },
  welcomemeet() { cfg.welcome.meets = true; goToWelcomeStep('rick') },
  welcomeend() { endWelcome(); S.exp = null },
  welcomeagain() { cfg.welcome = { step: 'use', starts: auto }; store('cfg', cfg); A.hub() }
});
/* It opens by itself only until the first answer. Closed later on, it waits for the island to be opened. */
function askFirstUse() {
  if (!cfg.welcome) return;
  WELCOME_READS[cfg.welcome.step]?.();
  if (cfg.welcome.step === 'use') { A.hub(); draw() }
}
