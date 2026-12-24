/* The AIs Rick may use: which are on this computer, their order, their models, and a test of each. */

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

/* one that nobody here has tried is turned on only after passing its test on this computer */
const needsTest = id => foundMind(id)?.is_proven === false && !cfg.rick.minds.find(mind => mind.id === id)?.passed;
const ABOUT_MINDS = { ollama: 'rick.is_local', copilot: 'rick.needs_gh', anthropic: 'rick.key_paid', openai: 'rick.key_paid', gemini: 'rick.key_gemini' };
function mindState({ id, on }, place) {
  const found = foundMind(id), test = mindTests[id];
  if (!found) return tr('rick.looking');
  if (!found.is_here) return tr('rick.not_here');
  if (!found.models.length) return tr('rick.model_missing');
  if (test?.isGoing) return tr('rick.testing');
  if (test) return test.took != null ? tr('rick.took', { time: oneDecimal(test.took / 1000) }) : tr('rick.fail_' + test.fail);
  if (needsTest(id)) return tr('rick.test_first');
  return !on ? tr(ABOUT_MINDS[id] ?? 'rick.is_online') : tr(place ? 'rick.reserve' : 'rick.main');
}
/* more than these do not fit in a line, so they wait behind the one in use */
const MODELS_IN_SIGHT = 4;
let choosingModelOf = '';
const modelName = name => name ? esc(name) : tr('rick.model_auto');
const modelChoices = ({ id, model }) => `<div class="row models"><div class="seg">${['', ...foundMind(id).models].map((name, at) => `<button data-do="mindmodel:${id},${at}" aria-pressed="${model === name}">${modelName(name)}</button>`).join('')}</div></div>`;
const modelButtons = mind => foundMind(mind.id).models.length <= MODELS_IN_SIGHT || choosingModelOf === mind.id ? modelChoices(mind)
  : `<button class="row" data-do="mindmodels:${mind.id}"><span class="g">${tr('rick.model', { name: modelName(mind.model) })}</span>${I('more')}</button>`;
const copyTest = ({ id }) => mindTests[id]?.report ? `<button class="row" data-do="mindcopy:${id}">${I('copy')}<span class="g">${tr('rick.copy_test')}</span></button>` : '';
function mindCard(mind) {
  const { id, on } = mind, place = mindsInUse().findIndex(other => other.id === id), logo = BRAND_NAMES[id] ? brandLogo(id, 'inline') : I(foundMind(id)?.needs_key ? 'key' : 'local'), usable = mindUsable(id);
  const step = foundMind(id) && nextStep(id);
  const testButton = step ? '' : usable && (on || needsTest(id)) ? `<button class="p fix" data-do="mindtest:${id}"${mindTests[id]?.isGoing ? ' disabled' : ''}>${tr('rick.test')}</button>` : '';
  const first = place > 0 ? bt('mindfirst:' + id, 'up', tr('rick.make_main'), 'n sm') : '';
  const power = `<button class="tog" role="switch" aria-checked="${on}" data-do="mind:${id}" aria-label="${mindName(id)}"${on || (usable && !needsTest(id)) ? '' : ' disabled'}></button>`;
  return `<div class="card"><div class="row">${logo}<span class="g">${mindName(id)}<small class="wrap">${step ? step.text : mindState(mind, place)}</small></span>${first}${step?.button ?? ''}${testButton}${step && !on ? '' : power}</div>${step?.below ?? ''}${on && usable ? modelButtons(mind) : ''}${copyTest(mind)}</div>`;
}
P.up = '<path d="M12 19V5M6 11l6-6 6 6"/>';
Object.assign(A, {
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
