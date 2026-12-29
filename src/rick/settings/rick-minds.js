/* The part of the settings with the AIs Rick may use: which are on this computer, their order, their models, and a test
   of each. */

P.local = '<rect x="3.500" y="5" width="17" height="11.500" rx="2"/><path d="M9 20h6M12 16.500V20"/>';
P.key = '<circle cx="8" cy="15.500" r="4"/><path d="M11 12.500l8.500-8.500M16 7.500l3 3"/>';
const MIND_NAMES = { ollama: 'Ollama', anthropic: 'Anthropic API', openai: 'OpenAI API', gemini: 'Gemini API' };
const mindName = id => MIND_NAMES[id] ?? BRAND_NAMES[id] ?? id;
/* the main one first */
const mindsInUse = () => cfg.rick.minds.filter(({ on }) => on).map(({ id, model }) => ({ id, model }));
const rickReady = () => cfg.rick.on && mindsInUse().length > 0;

/* { id, is_here, is_local, models } from minds/mod.rs, read when the page opens */
let mindsFound = null;
/* what the test of each one gave: { took } in ms or { fail }, and a report to copy */
const mindTests = {};
async function findMinds() {
  [mindsFound, modelPlan] = [await invoke('rick_minds') ?? [], modelPlan ?? await invoke('rick_ollama_plan')];
  // New ones go last, turned off.
  cfg.rick.minds = [...cfg.rick.minds, ...mindsFound.filter(({ id }) => !cfg.rick.minds.some(mind => mind.id === id)).map(({ id }) => ({ id, on: false, model: '' }))];
  store('cfg', cfg); draw();
}
const changeMind = (id, change) => { saveRick({ minds: cfg.rick.minds.map(mind => mind.id === id ? { ...mind, ...change } : mind) }); delete mindTests[id] };
const foundMind = id => mindsFound?.find(mind => mind.id === id);
const mindUsable = id => { const found = foundMind(id); return !!found?.is_here && found.models.length > 0 };
/* turned on, and still on this computer */
const mindsReady = () => mindsInUse().filter(({ id }) => !mindsFound || mindUsable(id));

/* one that nobody here has tried is turned on only after passing its test on this computer */
const needsTest = id => foundMind(id)?.is_proven === false && !cfg.rick.minds.find(mind => mind.id === id)?.passed;
const ABOUT_MINDS = { ollama: 'rick.is_local', copilot: 'rick.needs_gh', anthropic: 'rick.key_paid', openai: 'rick.key_paid', gemini: 'rick.key_gemini' };
/* in the ones that do not say it in ABOUT_MINDS */
const runsWhere = id => tr(foundMind(id).is_local ? 'rick.runs_here' : 'rick.runs_online');
/* a key is not an account to sign in to */
const mindFailure = id => { const { fail } = mindTests[id]; return tr(fail === 'signed_out' && foundMind(id)?.needs_key ? 'rick.key_refused' : 'rick.fail_' + fail, { ai: mindName(id) }) };
function mindState({ id, on }, place) {
  const found = foundMind(id), test = mindTests[id];
  if (!found) return tr('rick.looking');
  if (!found.is_here) return tr('rick.not_here');
  if (!found.models.length) return tr('rick.model_missing');
  if (test?.isGoing) return tr('rick.testing');
  if (test) return test.took != null ? tr('rick.took', { time: oneDecimal(test.took / 1000) }) : mindFailure(id);
  if (needsTest(id)) return tr('rick.test_first');
  if (!on && (found.is_local || !ABOUT_MINDS[id])) return tr(ABOUT_MINDS[id] ?? 'rick.is_online');
  return tr(on ? place ? 'rick.reserve' : 'rick.main' : ABOUT_MINDS[id]) + ' · ' + runsWhere(id);
}
/* more than these do not fit in a line, so they wait behind the one in use */
const MODELS_IN_SIGHT = 4;
let choosingModelOf = '';
const modelName = name => name ? esc(name) : tr('rick.model_auto');
const modelChoices = ({ id, model }) => `<div class="row models"><span>${tr('rick.model_label')}</span><div class="seg">${['', ...foundMind(id).models].map((name, at) => `<button data-do="mindmodel:${id},${at}" aria-pressed="${model === name}">${modelName(name)}</button>`).join('')}</div></div>`;
const modelButtons = mind => foundMind(mind.id).models.length <= MODELS_IN_SIGHT || choosingModelOf === mind.id ? modelChoices(mind)
  : `<button class="row" data-do="mindmodels:${mind.id}"><span class="g">${tr('rick.model', { name: modelName(mind.model) })}</span>${I('more')}</button>`;
const copyTest = ({ id }) => mindTests[id]?.report ? bt('mindcopy:' + id, 'copy', tr('rick.copy_test'), 'n sm') : '';
const mindLogo = id => BRAND_NAMES[id] ? brandLogo(id, 'inline') : I(foundMind(id)?.needs_key ? 'key' : 'local');
function mindRows(mind) {
  const { id, on } = mind, place = mindsInUse().findIndex(other => other.id === id), usable = mindUsable(id);
  const step = foundMind(id) && nextStep(id);
  const testButton = step ? '' : usable && (on || needsTest(id)) ? `<button class="p fix" data-do="mindtest:${id}"${mindTests[id]?.isGoing ? ' disabled' : ''}>${tr('rick.test')}</button>` : '';
  const first = place > 0 ? bt('mindfirst:' + id, 'up', tr('rick.make_main'), 'n sm') : '';
  // Nothing to turn on before the next step is done.
  const power = step && !on ? '' : `<button class="tog" role="switch" aria-checked="${on}" data-do="mind:${id}" aria-label="${mindName(id)}"${on || (usable && !needsTest(id)) ? '' : ' disabled'}></button>`;
  return rowSaying(mindName(id), step ? step.text : mindState(mind, place), copyTest(mind) + first + (step?.button ?? '') + testButton + power, mindLogo(id)) + (step?.below ?? '') + (on && usable ? modelButtons(mind) : '');
}
/* the ones turned off wait folded, unless there is nothing else to see */
function otherMinds() {
  const others = cfg.rick.minds.filter(({ id, on }) => !on && !isMissingKey(id)), rows = () => others.map(mindRows).join('');
  if (!others.length) return '';
  return inCard(mindsInUse().length ? foldRow('others', tr('rick.others'), others.map(({ id }) => mindName(id)).join(', '), rows) : rows());
}
const startsLocal = () => { const [first, ...others] = mindsInUse(); return !!foundMind(first?.id)?.is_local && others.some(({ id }) => !foundMind(id)?.is_local) };
const WHAT_GOES = ['request', 'talk', 'memory', 'pc', 'needs', 'file'];
const whatGoes = () => `<div class="folded"><ul>${WHAT_GOES.map(what => `<li>${tr('rick.sends_' + what)}</li>`).join('')}</ul><p>${tr('rick.sends_note')}</p></div>`;
RICK_PARTS.rickai = {
  isMissing: () => !mindsReady().length,
  opens() { findMinds(); lookAround() },
  draw: (first = '') => partTitle(tr('rick.part_ai'), tr('rick.ai_hint')) + first + cfg.rick.minds.filter(({ on }) => on).map(mind => inCard(mindRows(mind))).join('') + otherMinds()
    + inCard((startsLocal() ? toggle(tr('rick.leaves'), cfg.rick.leaves, 'rickleaves') : '') + foldRow('keys', tr('rick.keys'), keysSummary(), keyRows) + foldRow('sends', tr('rick.sends'), '', whatGoes))
};
P.up = '<path d="M12 19V5M6 11l6-6 6 6"/>';
Object.assign(A, {
  rickleaves() { saveRick({ leaves: !cfg.rick.leaves }) },
  mind(id) { const { on } = cfg.rick.minds.find(mind => mind.id === id); changeMind(id, { on: !on }) },
  mindfirst(id) { const { minds } = cfg.rick; saveRick({ minds: [minds.find(mind => mind.id === id), ...minds.filter(mind => mind.id !== id)] }) },
  mindcopy(id) { invoke('copy_text', { text: mindTests[id].report }); flash('copied', 1600, { text: tr('rick.copy_test') }) },
  mindmodels(id) { choosingModelOf = id },
  mindmodel(choice) { const [id, at] = choice.split(','); choosingModelOf = ''; changeMind(id, { model: ['', ...foundMind(id).models][at] }) },
  async mindtest(id) {
    const { model } = cfg.rick.minds.find(mind => mind.id === id);
    mindTests[id] = { isGoing: true };
    const test = await invoke('rick_test', { choice: { id, model } }) ?? { fail: 'offline', report: '' };
    if (test.took != null) changeMind(id, { passed: true });
    mindTests[id] = test; draw();
  }
});
