/* The AIs Rick may use: which are on this computer, their order, their models, and a test of each. */

P.local = '<rect x="3.500" y="5" width="17" height="11.500" rx="2"/><path d="M9 20h6M12 16.500V20"/>';
const MIND_NAMES = { ollama: 'Ollama' };
const mindName = id => MIND_NAMES[id] ?? BRAND_NAMES[id] ?? id;
/* the main one first */
const mindsInUse = () => cfg.rick.minds.filter(({ on }) => on).map(({ id, model }) => ({ id, model }));
const rickReady = () => cfg.rick.on && mindsInUse().length > 0;

/* { id, is_here, is_local, models } from minds/mod.rs, read when the page opens */
let mindsFound = null;
/* what the test of each one gave: a time in ms, or why it failed */
const mindTests = {};
async function findMinds() {
  mindsFound = await invoke('rick_minds') ?? [];
  // New ones go last, turned off.
  cfg.rick.minds = [...cfg.rick.minds, ...mindsFound.filter(({ id }) => !cfg.rick.minds.some(mind => mind.id === id)).map(({ id }) => ({ id, on: false, model: '' }))];
  store('cfg', cfg); draw();
}
const changeMind = (id, change) => { saveRick({ minds: cfg.rick.minds.map(mind => mind.id === id ? { ...mind, ...change } : mind) }); delete mindTests[id] };
const foundMind = id => mindsFound?.find(mind => mind.id === id);
const mindUsable = id => { const found = foundMind(id); return !!found?.is_here && found.models.length > 0 };

function mindState({ id, on }, place) {
  const found = foundMind(id), test = mindTests[id];
  if (!found) return tr('rick.looking');
  if (!found.is_here) return tr('rick.not_here');
  if (!found.models.length) return tr('rick.closed_ollama');
  if (test?.isGoing) return tr('rick.testing');
  if (test) return test.ms ? tr('rick.took', { time: oneDecimal(test.ms / 1000) }) : tr('rick.fail_' + test.fail);
  return !on ? tr(found.is_local ? 'rick.is_local' : 'rick.is_online') : tr(place ? 'rick.reserve' : 'rick.main');
}
const modelButtons = ({ id, model }) => `<div class="row models"><div class="seg">${['', ...foundMind(id).models].map((name, at) => `<button data-do="mindmodel:${id},${at}" aria-pressed="${model === name}">${name ? esc(name) : tr('rick.model_auto')}</button>`).join('')}</div></div>`;
function mindCard(mind) {
  const place = mindsInUse().findIndex(({ id }) => id === mind.id), logo = BRAND_NAMES[mind.id] ? brandLogo(mind.id, 'inline') : I('local'), usable = mindUsable(mind.id);
  return `<div class="card"><div class="row">${logo}<span class="g">${mindName(mind.id)}<small class="wrap">${mindState(mind, place)}</small></span>${place > 0 ? bt('mindfirst:' + mind.id, 'up', tr('rick.make_main'), 'n sm') : ''}${mind.on && usable ? `<button class="p fix" data-do="mindtest:${mind.id}">${tr('rick.test')}</button>` : ''}
    <button class="tog" role="switch" aria-checked="${mind.on}" data-do="mind:${mind.id}" aria-label="${mindName(mind.id)}"${usable || mind.on ? '' : ' disabled'}></button></div>${mind.on && usable ? modelButtons(mind) : ''}</div>`;
}
P.up = '<path d="M12 19V5M6 11l6-6 6 6"/>';
Object.assign(A, {
  mind(id) { const { on } = cfg.rick.minds.find(mind => mind.id === id); changeMind(id, { on: !on }) },
  mindfirst(id) { const { minds } = cfg.rick; saveRick({ minds: [minds.find(mind => mind.id === id), ...minds.filter(mind => mind.id !== id)] }) },
  mindmodel(choice) { const [id, at] = choice.split(','); changeMind(id, { model: ['', ...foundMind(id).models][at] }) },
  async mindtest(id) {
    const { model } = cfg.rick.minds.find(mind => mind.id === id);
    mindTests[id] = { isGoing: true };
    mindTests[id] = await T_.core.invoke('rick_test', { choice: { id, model } }).then(ms => ({ ms }), fail => ({ fail: typeof fail === 'string' ? fail : 'offline' }));
    draw();
  }
});
