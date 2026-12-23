/* Newer versions of the island: looked for once a day when the user turns it on, and installed only when they ask. */

Object.assign(P, { update: '<path d="M12 4v10M8 10.500l4 4 4-4M5 16.500v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1"/>' });
Object.assign(RANK, { update: 2, updated: 2 });

const UPDATE_LOOKED_EVERY_MS = 24 * 3600000, UPDATE_CHECKED_EVERY_MS = 3600000, UPDATE_FIRST_LOOK_MS = 60000;
/* step: '', 'looking', 'none', 'found', 'getting' or 'failed' */
const update = { possible: false, step: '', version: '', percent: 0 };
const updateFound = () => ['found', 'getting', 'failed'].includes(update.step) && !!update.version;

async function lookForUpdate() {
  if (['looking', 'getting'].includes(update.step)) return;
  Object.assign(update, { step: 'looking' }); draw();
  try {
    const version = await T_.core.invoke('look_for_update') ?? '';
    Object.assign(update, { step: version ? 'found' : 'none', version });
    store('updatelooked', Date.now());
  } catch (reason) { console.error('look for update', reason); Object.assign(update, { step: 'failed', version: '' }) }
  draw();
}
/* each version is told once; held back by quiet hours, it is still owed */
function tellUpdate() {
  if (!updateFound() || load('updatetold', '') === update.version || !allowed('update')) return;
  store('updatetold', update.version);
  flash('update', 15000, { version: update.version });
}
async function watchUpdates() {
  if (!cfg.updates || !update.possible) return;
  if (!(Date.now() - load('updatelooked', 0) < UPDATE_LOOKED_EVERY_MS)) await lookForUpdate();
  tellUpdate();
}
async function installUpdate() {
  Object.assign(update, { step: 'getting', percent: 0 }); draw();
  // When it works, the island closes before answering.
  try { await T_.core.invoke('install_update') } catch (reason) { console.error('install update', reason); update.step = 'failed'; draw() }
}
listen('update_progress', percent => { update.percent = percent; draw() });

/* ---------- how it is shown ---------- */
const updateButton = (act, name) => `<button class="p a fix" data-do="${act}">${tr(name)}</button>`;
N.update = ({ version }) => [I('update'), tr('update.found', { version: esc(version) }), tr('update.restarts'), updateButton('getupdate', 'update.install'), 440];
N.updated = ({ version }) => [`<span class="good">${I('ok')}</span>`, tr('update.done', { version: esc(version) }), '', '', 340];

const UPDATE_TEXTS = {
  looking: () => tr('update.looking'), none: () => tr('update.none'), getting: () => tr('update.getting', { percent: update.percent }),
  found: () => tr('update.restarts'), failed: () => tr(update.version ? 'update.not_installed' : 'update.failed')
};
function updateRow() {
  const name = updateFound() ? tr('update.found', { version: esc(update.version) }) : tr('update.title'), text = UPDATE_TEXTS[update.step]?.() ?? '';
  const button = ['looking', 'getting'].includes(update.step) ? '' : updateFound() ? updateButton('getupdate', 'update.install') : `<button class="p fix" data-do="lookupdate">${tr('update.look')}</button>`;
  return `<div class="row"><span class="g wrap">${name}${text ? `<small class="wrap">${text}</small>` : ''}</span>${button}</div>`;
}
const updateSwitch = () => toggle(tr('update.auto'), cfg.updates, 'updates');
/* a copy that did not come from the installer has nothing to update */
const updateRows = () => update.possible ? updateSwitch() + hintLine(tr('update.hint')) + updateRow() : '';
const updateAlert = () => updateFound() ? updateRow() : '';

async function startUpdates() {
  update.possible = !!await invoke('can_update');
  if (!update.possible) return;
  setTimeout(watchUpdates, UPDATE_FIRST_LOOK_MS);
  setInterval(watchUpdates, UPDATE_CHECKED_EVERY_MS);
  draw();
}
/* the first time each version opens, unless there was none before it */
function tellUpdated(version) {
  const before = load('version', '');
  if (before === version) return;
  store('version', version);
  if (before) flash('updated', 6000, { version });
}
Object.assign(A, {
  updates() { cfg.updates = !cfg.updates; store('cfg', cfg); if (cfg.updates) watchUpdates() },
  lookupdate() { lookForUpdate() },
  getupdate() { if (S.note?.k === 'update') { next(); S.exp = 'hub'; S.tab = 'set'; S.sub = 'general' } installUpdate() }
});
