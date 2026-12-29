/* What is still missing for an AI to work, and one button for the next step: installing its program, signing in, or
   leaving Ollama with a model. The installing itself is of the checkup page. */

/* in the order they are needed. Rick finds the sign-in of Copilot in the GitHub CLI. */
const NEEDS_PROGRAMS = { claude: ['claude'], codex: ['codex'], copilot: ['copilot', 'github'], grok: ['grok'], antigravity: ['antigravity'], ollama: ['ollama'] };
const SIGNS_IN_WITH = { claude: 'claude', codex: 'codex', copilot: 'github', grok: 'grok', antigravity: 'antigravity' };
const missingProgram = id => { const [own, other] = NEEDS_PROGRAMS[id] ?? []; return own && !foundMind(id)?.is_here ? own : other && findings && !findings[other] ? other : null };
const isSignedOut = id => mindTests[id]?.fail === 'signed_out' && !!SIGNS_IN_WITH[id];

/* { model, megabytes, is_slow_here } from Rust; percent while it downloads */
let modelPlan = null, modelPercent = null, modelFailed = false;
listen('rick-model', percent => { if (modelPercent != null) { modelPercent = percent; draw() } });
const needsModel = id => id === 'ollama' && !!foundMind(id)?.is_here && !foundMind(id).models.length;
const gigabytes = megabytes => oneDecimal(megabytes / 1000);

const helperTerms = helper => ({ helper, text: installTerms(helper), act: 'install:' + helper, name: tr('check.install') });
const modelTerms = () => ({ helper: 'model', text: tr('rick.model_terms', { model: modelPlan.model, size: gigabytes(modelPlan.megabytes) }) + (modelPlan.is_slow_here ? ' ' + tr('rick.model_slow') : ''), act: 'modelget', name: tr('rick.model_prepare') });
const confirmsFor = ({ helper, text, act, name }) => S.confirming !== 'install-' + helper ? '' : `<div class="row confirming"><span class="g wrap"><small class="wrap">${text}</small></span>${fixButton({ act: 'confirm:', name: tr('check.cancel') })}${fixButton({ act, name }, 'a')}</div>`;
const asksFor = (helper, name) => S.confirming === 'install-' + helper ? '' : fixButton(fix('confirm:install-' + helper, name));

/* { text, button, below } of the next step, or null when nothing is missing */
function nextStep(id) {
  const helper = missingProgram(id), doing = helperDoing(helper ?? SIGNS_IN_WITH[id]);
  if (doing) return { text: tr('check.' + doing), button: doing === 'queued' ? fixButton(leaveLineFix(helper ?? SIGNS_IN_WITH[id])) : '', below: '' };
  if (helper) {
    if (installFailed(helper) || findings && !findings.installer) return { text: tr(findings?.installer ? 'check.install_failed' : 'check.no_installer'), button: fixButton(fix('helperpage:' + helper, tr('check.open_page'))), below: '' };
    return { text: tr('check.not_installed', HELPERS[helper]), button: asksFor(helper, tr('check.install')), below: confirmsFor(helperTerms(helper)) };
  }
  if (needsModel(id)) {
    if (modelPercent != null) return { text: modelPercent < 0 ? tr('rick.model_opening') : tr('rick.voice_getting', { percent: modelPercent }), button: fixButton(fix('modelstop', tr('check.cancel'))), below: '' };
    return modelPlan && { text: tr(modelFailed ? 'rick.model_failed' : 'rick.model_missing'), button: asksFor('model', tr('rick.model_prepare')), below: confirmsFor(modelTerms()) };
  }
  if (isSignedOut(id)) return { text: tr('check.signed_out'), button: fixButton(fix('signin:' + SIGNS_IN_WITH[id], tr('check.sign_in')), 'a'), below: '' };
  return null;
}
/* the test spends a request, so out of the page of the AIs it is only for one in use, or just picked in the introduction */
const isMindInSight = id => S.sub === 'rickai' || !!id && cfg.welcome?.mind === id || (S.sub === 'check' || cfg.welcome?.step === 'rick') && cfg.rick.on && mindsInUse().some(mind => mind.id === id);
/* one step ends and the next is already seen: the test says whether it is signed in */
WHEN_HELPED.push(async (helper, doing, done) => {
  const id = Object.keys(NEEDS_PROGRAMS).find(id => NEEDS_PROGRAMS[id].includes(helper));
  if (!isMindInSight(id)) return;
  await findMinds();
  if (id && done && mindUsable(id) && !missingProgram(id)) { A.mindtest(id); draw() }
});
Object.assign(A, {
  async modelget() {
    S.confirming = ''; modelPercent = -1; modelFailed = false;
    const why = await invoke('rick_ollama_prepare');
    modelPercent = null; modelFailed = !!why && why !== 'stopped';
    await findMinds();
    if (!why) { A.mindtest('ollama'); draw() }
  },
  modelstop() { invoke('rick_ollama_stop') }
});
