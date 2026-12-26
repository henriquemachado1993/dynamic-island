/* In the page of the AIs: the small models that understand on this computer. Each one is downloaded only when the user
   asks, after its terms, and may be deleted. */

/* it answers before the AIs, so it comes before them in the page */
const HUNCH_TERMS = { gemma: 'https://gemma.ai/resources/terms/', e5: 'https://huggingface.co/intfloat/multilingual-e5-base' };
/* [{ id, megabytes, stays, is_here }], with what is downloaded and what stays after the cut, or null before it is read */
let hunches = null;
/* { id, percent } of the one being downloaded, and { id, why } of the one that did not work */
let hunchFetching = null, hunchFailed = null;
HEARD_FROM_EARS.fetching = (next => told => { if (hunchFetching && told.what === 'hunch-' + hunchFetching.id) hunchFetching.percent = told.percent; else next(told) })(HEARD_FROM_EARS.fetching);
async function readHunches() { hunches = await invoke('rick_hunch_models') ?? []; draw() }

const hunchProgress = () => `${hunchFetching.percent < 100 ? tr('rick.voice_getting', { percent: hunchFetching.percent }) : tr('hunch.cutting')}<span class="bar"><i style="width:${hunchFetching.percent}%"></i></span>`;
/* `name`, `about` and `act` are of the introduction (welcome-steps.js), which suggests the first one */
function hunchRow({ id, megabytes, stays, is_here }, { name = HUNCH_NAMES[id], about = tr(`hunch.${id}_about`), act = 'hunchget:' + id } = {}) {
  const what = 'hunch-' + id;
  if (hunchFetching?.id === id) return rowSaying(name, hunchProgress(), fixButton(fix('voicestop', tr('check.cancel'))));
  if (isDeleting(what)) return deleteRow('hunchremove:' + id, tr('rick.delete_ask', { n: stays }));
  if (is_here) return rowSaying(name, tr(cfg.rick.hunch === id ? 'hunch.in_use' : 'hunch.is_here'), deleteButton(what, tr('speech.remove', { n: stays })) + switchFor('hunchuse:' + id, cfg.rick.hunch === id, name));
  const terms = confirmsFor({ helper: what, text: `${tr(`hunch.${id}_terms`, { n: megabytes, stays })} <button class="text-link" data-do="hunchterms:${id}">${tr('speech.rules')}</button>`, act, name: tr('hunch.agree') });
  if (terms) return terms;
  const failed = hunchFailed?.id === id ? tr(hunchFailed.why === 'broken' ? 'hunch.broken' : 'rick.voice_get_failed') : about;
  return rowSaying(name, failed, hunchFetching || isFetchingVoice() ? '' : fixButton(fix('confirm:install-' + what, tr('speech.download', { n: megabytes }))));
}
/* which one answers first, by their names */
const hunchOrder = () => { const names = mindsInUse().map(({ id }) => mindName(id)); return usesHunch() && names.length ? `<div class="hint">${esc([tr('hunch.title'), ...names].join(' → '))}</div>` : '' };
const hunchHint = () => tr('hunch.hint') + ' ' + (mainMindName() ? tr('hunch.rest_goes', { ai: esc(mainMindName()) }) : tr('hunch.rest_needs'));
const hunchCard = () => hunches?.length ? inCard(rowSaying(tr('hunch.title'), hunchHint()) + hunches.map(model => hunchRow(model)).join('')) + hunchOrder() : '';
const opensMinds = RICK_PARTS.rickai.opens, drawsMinds = RICK_PARTS.rickai.draw;
Object.assign(RICK_PARTS.rickai, { opens() { opensMinds(); readHunches() }, draw: () => drawsMinds(hunchCard()) });

/* tried at once, which is how it is known to work on this computer */
async function useHunch(id) {
  const works = await invoke('rick_hunch_open', { id });
  saveRick({ hunch: works ? id : '' }); hunchFailed = works ? null : { id, why: 'broken' };
  draw();
}
Object.assign(A, {
  hunchterms(id) { invoke('open_link', { address: HUNCH_TERMS[id] }) },
  async hunchget(id) {
    S.confirming = ''; hunchFailed = null; hunchFetching = { id, percent: 0 }; draw();
    const why = await invoke('rick_hunch_get', { id });
    hunchFetching = null;
    if (why && why !== 'stopped') hunchFailed = { id, why: 'download' };
    await readHunches();
    if (!why) await useHunch(id);
  },
  hunchuse(id) { if (cfg.rick.hunch !== id) return void useHunch(id); saveRick({ hunch: '' }); invoke('rick_hunch_close') },
  async hunchremove(id) {
    S.confirming = '';
    if (cfg.rick.hunch === id) saveRick({ hunch: '' });
    await invoke('rick_hunch_remove', { id }); readHunches();
  }
});
