/* The step of the introduction that gives Rick an AI: picking it, installing it, signing in and trying it, without
   leaving the step. What is still missing for each AI comes from mind-setup.js. */

const isMindOn = id => cfg.rick.on && mindsInUse().some(mind => mind.id === id);
const isMindHere = id => mindUsable(id) && !missingProgram(id);
const isFollowedToo = id => followedAgents().includes(id);
/* without winget nothing is installed from here, and a key becomes the short way */
const canInstall = () => !findings || findings.installer;

/* the one turned on here (`turnedOn`, kept with the step) gives its place to the next one picked: what is asked goes only
   where the page says */
function turnOnWelcomeMind(id) {
  const { minds } = cfg.rick, { turnedOn } = cfg.welcome, replaced = turnedOn !== id && turnedOn;
  if (!minds.find(mind => mind.id === id).on) cfg.welcome.turnedOn = id;
  saveRick({ minds: [{ ...minds.find(mind => mind.id === id), on: true }, ...minds.filter(mind => mind.id !== id).map(mind => mind.id === replaced ? { ...mind, on: false } : mind)] });
  if (!cfg.rick.on) A.rickon();
}
/* an installed AI may still be signed out, and it is better to know here than in the first request */
const tryWelcomeMind = id => { if (isMindHere(id) && !mindTests[id]) return A.mindtest(id) };
/* one that has to pass its test first is turned on when it does */
const testsMind = A.mindtest;
A.mindtest = async id => {
  await testsMind(id);
  if (cfg.welcome?.mind === id && !isMindOn(id) && !needsTest(id)) { turnOnWelcomeMind(id); draw() }
};

/* ---------- the list ---------- */
/* the ones here come first, and among them the one already used to code */
const offeredFirst = (a, b) => isMindHere(b.id) - isMindHere(a.id) || isFollowedToo(b.id) - isFollowedToo(a.id);
function aboutOffered(id) {
  if (foundMind(id).is_local) return tr('rick.is_local');
  if (foundMind(id).needs_key) return tr('rick.key_here');
  if (!isMindHere(id)) return tr('welcome.mind_missing', HELPERS[id]);
  return tr(isFollowedToo(id) ? 'welcome.mind_followed' : 'welcome.mind_here');
}
const mindOffered = ({ id }) => rowSaying(mindName(id), aboutOffered(id), fixButton(fix('welcomemind:' + id, tr('welcome.use_mind'))), mindLogo(id));
const keysOffered = () => canInstall() ? foldRow('keys', tr('rick.keys'), keysSummary(), keyRows) : rowSaying(tr('rick.keys'), tr('welcome.keys_instead')) + keyRows();
function mindsOffered() {
  const offered = mindsFound.filter(({ needs_key, is_here, is_proven }) => needs_key ? is_here : is_proven).sort(offeredFirst), untried = mindsFound.filter(({ needs_key, is_proven }) => !needs_key && !is_proven);
  const list = offered.map(mindOffered).join('') + (untried.length ? foldRow('untried', tr('rick.others'), untried.map(({ id }) => mindName(id)).join(', '), () => `<div class="folded">${tr('welcome.untried_hint')}</div>` + untried.map(mindOffered).join('')) : '');
  const needsKey = !canInstall() && !offered.some(({ id }) => isMindHere(id));
  return `<div class="group-title">${tr('welcome.pick_mind')}</div><div class="hint">${tr('welcome.pick_mind_hint')}</div>` + inCard(needsKey ? keysOffered() + list : list + keysOffered());
}

/* ---------- the one picked ---------- */
/* said before the first request: who gets what is asked */
const whoGetsIt = id => foundMind(id)?.is_local ? tr('welcome.mind_local') : tr('welcome.mind_online', { maker: HELPERS[id]?.maker ?? mindName(id) });
function mindTried(id) {
  const step = nextStep(id), test = mindTests[id], testButton = fixButton(fix('mindtest:' + id, tr('rick.test')));
  if (step) return rowSaying(step.text, '', step.button) + step.below;
  if (test?.isGoing) return rowSaying(tr('rick.testing'), '');
  if (test?.fail) return rowSaying(mindFailure(id), '', testButton);
  return test ? rowSaying(tr('welcome.mind_works'), '', '', I('ok')) : rowSaying(tr('welcome.mind_untried'), '', testButton);
}
const mindPicked = id => inCard(rowSaying(mindName(id), whoGetsIt(id), fixButton(fix('welcomechange', tr('welcome.change_mind'))), mindLogo(id)) + mindTried(id));
const mindShown = () => S.changingMind ? undefined : cfg.welcome.mind ?? (cfg.rick.on ? mindsInUse()[0]?.id : undefined);

/* ---------- the step ---------- */
const rickVoiceRow = () => rickVoice && !rickVoice.is_here ? inCard(hearingRow()) : '';
/* optional, and only the recommended one: the other is in the settings */
function hunchOffered(hasMind) {
  const [model] = hunches ?? [];
  if (!model) return '';
  return inCard(hunchRow(model, { name: tr('hunch.title'), about: tr(hasMind ? 'welcome.hunch_hint' : 'welcome.hunch_alone'), act: 'welcomehunch:' + model.id }));
}
function rickOffered() {
  if (!mindsFound) return `<div class="zone">${tr('rick.looking')}</div>`;
  const id = mindShown();
  return (id ? mindPicked(id) : mindsOffered()) + hunchOffered(!!id) + (cfg.rick.on ? rickVoiceRow() + rowSaying(tr('rick.use'), '', switchFor('welcomerick', true, tr('rick.use'))) : '');
}
/* the key is copied from the page of the service */
HOLDS_OPEN.push(() => cfg.welcome?.step === 'rick' && !!pastingKeyOf && (openedFold === 'keys' || !canInstall()));
Object.assign(A, {
  welcomemind(id) {
    S.changingMind = false; S.confirming = openedFold = pastingKeyOf = '';
    cfg.welcome.mind = id; store('cfg', cfg);
    if (!needsTest(id)) turnOnWelcomeMind(id);
    return tryWelcomeMind(id);
  },
  welcomechange() { S.changingMind = true; S.confirming = '' },
  /* only to turn him off: picking an AI is what turns him on */
  welcomerick() { delete cfg.welcome.mind; A.rickon() },
  /* with it he already does what is simple, also without any AI */
  welcomehunch(id) { if (!cfg.rick.on) A.rickon(); return A.hunchget(id) }
});
