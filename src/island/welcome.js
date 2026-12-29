/* The first time the island opens: a short walk through what to choose, one step at a time. Each choice counts at once.
   What each step shows is in welcome-steps.js. */

/* kept until it is finished or skipped: { step, starts, use, meets }. `starts`: the island is to open with Windows. It comes
   turned on, so it is only done when the user goes on from the step where it can be seen. `use`: the card picked in the
   first step. `meets`: an everyday user asked to know Rick. */
if (!localStorage.cfg) { cfg.welcome = { step: 'use', starts: true }; cfg.hidden = [...CODER_TABS] }
/* left by a version that only had the first question */
if (cfg.welcome === true) cfg.welcome = { step: 'use', starts: true };

/* in everyday use Rick is an invitation at the end, and not a step */
const meetsRick = () => cfg.welcome.use !== 'general' || !!cfg.welcome.meets;
const welcomeSteps = () => ['use', 'look', 'on', ...codes() ? ['agents'] : [], ...meetsRick() ? ['rick'] : [], 'ready'];
/* what a step shows that has to be asked for first */
const WELCOME_READS = {
  agents() { lookAround(); if (githubOn()) askGithub() },
  rick() { findMinds(); readRickVoice(); readHunches() }
};
function goToWelcomeStep(step) {
  cfg.welcome.step = step; store('cfg', cfg);
  S.confirming = ''; S.leavingClaude = false;
  WELCOME_READS[step]?.();
}
async function startWithWindows(isWanted) {
  if (isWanted !== auto) auto = await invoke('autostart', { set: isWanted }) ?? auto;
  draw();
}
function endWelcome() { delete cfg.welcome; store('cfg', cfg) }

/* ---------- Rick ---------- */
/* the AIs that need nothing else to be used: no key to paste, no test to pass */
const readyMinds = () => (mindsFound ?? []).filter(({ id, needs_key }) => !needs_key && mindUsable(id) && !needsTest(id));
/* the one turned on here gives its place to the next one picked: what is asked goes only where the page says */
let mindPickedHere = '';
/* an installed AI may still be signed out, and it is better to know here than in the first request */
const tryWelcomeMind = id => { if (!mindTests[id]) A.mindtest(id) };
function pickWelcomeMind(id) {
  const { minds } = cfg.rick, replaced = mindPickedHere !== id && mindPickedHere;
  if (!minds.find(mind => mind.id === id).on) mindPickedHere = id;
  saveRick({ minds: [{ ...minds.find(mind => mind.id === id), on: true }, ...minds.filter(mind => mind.id !== id).map(mind => mind.id === replaced ? { ...mind, on: false } : mind)] });
}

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
  welcomerick() {
    A.rickon();
    if (!cfg.rick.on) return;
    if (!mindsInUse().length) pickWelcomeMind(readyMinds()[0].id);
    tryWelcomeMind(mindsInUse()[0].id);
  },
  /* with it he already does what is simple, also without any AI */
  welcomehunch(id) { if (!cfg.rick.on) A.rickon(); return A.hunchget(id) },
  welcomemind(id) { pickWelcomeMind(id); tryWelcomeMind(id) },
  welcomeminds() { endWelcome(); if (!cfg.rick.on) A.rickon(); openRickPart('rickai') },
  welcomeend() { endWelcome(); S.exp = null },
  welcomeagain() { cfg.welcome = { step: 'use', starts: auto }; store('cfg', cfg); A.hub() }
});
/* It opens by itself only until the first answer. Closed later on, it waits for the island to be opened. */
function askFirstUse() {
  if (!cfg.welcome) return;
  WELCOME_READS[cfg.welcome.step]?.();
  if (cfg.welcome.step === 'use') { A.hub(); draw() }
}
