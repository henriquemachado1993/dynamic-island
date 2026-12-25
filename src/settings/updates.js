/* Newer versions of the island: looked for each time the island opens and once a day while it stays
   open, when the user turns it on, and installed only when they ask. */

Object.assign(P, { update: '<path d="M12 4v10M8 10.500l4 4 4-4M5 16.500v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1"/>' });
Object.assign(RANK, { update: 2, updated: 2 });

const UPDATE_TOLD_FOR_MS = 15000;
const UPDATE_LOOKED_EVERY_MS = 24 * 3600000, UPDATE_CHECKED_EVERY_MS = 3600000, UPDATE_FIRST_LOOK_MS = 10000;
/* the island opens with Windows, often before the internet does */
const UPDATE_TRIES_AGAIN_MS = 60000, MOST_TRIES_AGAIN = 5;
/* both start over with the island, so a version left for later is told again */
let updateLookedAt = 0, updateTold = '';
/* step: '', 'looking', 'none', 'found', 'getting' or 'failed' */
const update = { possible: false, step: '', version: '', news: [], percent: 0 };
let isPeekingNews = false;
const updateFound = () => ['found', 'getting', 'failed'].includes(update.step) && !!update.version;

async function lookForUpdate() {
  if (['looking', 'getting'].includes(update.step)) return;
  Object.assign(update, { step: 'looking' }); draw();
  try {
    const { version = '', news } = await T_.core.invoke('look_for_update') ?? {};
    Object.assign(update, { step: version ? 'found' : 'none', version, news: Array.isArray(news) ? news.filter(one => typeof one?.version === 'string') : [] });
    updateLookedAt = Date.now();
  } catch (reason) { console.error('look for update', reason); Object.assign(update, { step: 'failed', version: '' }) }
  draw();
}
/* once each time the island is opened; held back by quiet hours, it is still owed */
function tellUpdate() {
  if (!updateFound() || updateTold === update.version || !allowed('update')) return;
  updateTold = update.version;
  flash('update', UPDATE_TOLD_FOR_MS, { version: update.version });
}
async function watchUpdates() {
  if (!cfg.updates || !update.possible) return;
  if (!(Date.now() - updateLookedAt < UPDATE_LOOKED_EVERY_MS)) await lookForUpdate();
  tellUpdate();
}
async function watchFromStart(triesLeft = MOST_TRIES_AGAIN) {
  await watchUpdates();
  if (update.step === 'failed' && !update.version && triesLeft) setTimeout(() => watchFromStart(triesLeft - 1), UPDATE_TRIES_AGAIN_MS);
}
async function installUpdate() {
  Object.assign(update, { step: 'getting', percent: 0 }); noticeStays(0); draw();
  // When it works, the island closes before answering.
  try { await T_.core.invoke('install_update') } catch (reason) { console.error('install update', reason); update.step = 'failed'; noticeStays(UPDATE_TOLD_FOR_MS); draw() }
}
listen('update_progress', percent => { update.percent = percent; draw() });

/* ---------- how it is shown ---------- */
const changesButton = () => newsAhead().length ? `<button class="p fix" data-do="seechanges">${tr('news.changes')}</button>` : '';
const updateButton = (act, name) => `<button class="p a fix" data-do="${act}">${tr(name)}</button>`;
/* all of it happens in the notice: from here on nobody has to look for where the download is */
const UPDATE_NOTICES = {
  getting: version => [tr(update.percent < 100 ? 'update.getting_version' : 'update.installing', { version }), `<span class="track notice-track"><i data-bar="update" style="width:${update.percent}%"></i></span>`, `<b class="num">${update.percent}%</b>`],
  failed: version => [tr('update.found', { version }), tr('update.not_installed'), updateButton('getupdate', 'common.retry')],
  found: version => [tr('update.found', { version }), tr('update.restarts'), changesButton() + updateButton('getupdate', 'update.install')]
};
N.update = ({ version }) => [I('update'), ...(UPDATE_NOTICES[update.step] ?? UPDATE_NOTICES.found)(esc(version)), 540];
const noticeStays = ms => { if (S.note?.k === 'update') { S.note.ms = ms; arm(ms) } };

const UPDATE_TEXTS = {
  looking: () => tr('update.looking'), none: () => tr('update.none'), getting: () => tr('update.getting', { percent: update.percent }),
  found: () => tr('update.restarts'), failed: () => tr(update.version ? 'update.not_installed' : 'update.failed')
};
/* what changes for who has this version, which may be older than the one before */
const newsAhead = () => updateFound() && update.step !== 'getting' ? newsBetween(update.news, appVersion, update.version) : [];
function updateWithNews(name, text, ahead) {
  const changes = ahead.map(one => `${ahead.length > 1 ? `<b>${one.version}</b>` : ''}<div class="changes">${changesOf(one)}</div>`).join('');
  return `<div class="row"><span class="g wrap">${name}<small class="wrap">${text}</small></span></div>${isPeekingNews ? `<div class="next-news">${changes}</div>` : ''}
    <div class="row news-ends"><button class="p fix" data-do="peeknews" aria-expanded="${isPeekingNews}">${tr(isPeekingNews ? 'news.less' : 'news.changes')}</button>${updateButton('getupdate', 'update.install')}</div>`;
}
function updateRow() {
  const name = updateFound() ? tr('update.found', { version: esc(update.version) }) : tr('update.title'), text = UPDATE_TEXTS[update.step]?.() ?? '';
  const ahead = newsAhead();
  if (ahead.length) return updateWithNews(name, text, ahead);
  const button = ['looking', 'getting'].includes(update.step) ? '' : updateFound() ? updateButton('getupdate', 'update.install') : `<button class="p fix" data-do="lookupdate">${tr('update.look')}</button>`;
  return `<div class="row"><span class="g wrap">${name}${text ? `<small class="wrap">${text}</small>` : ''}</span>${button}</div>`;
}
const updateSwitch = () => toggle(tr('update.auto'), cfg.updates, 'updates');
/* a copy that did not come from the installer has nothing to update */
const updateRows = () => update.possible ? updateSwitch() + updateRow() : '';
const updateHint = () => update.possible ? hintLine(tr('update.hint')) : '';
const updateAlert = () => updateFound() ? `<div class="card">${updateRow()}</div>` : '';

async function startUpdates() {
  update.possible = !!await invoke('can_update');
  if (!update.possible) return;
  setTimeout(watchFromStart, UPDATE_FIRST_LOOK_MS);
  setInterval(watchUpdates, UPDATE_CHECKED_EVERY_MS);
  draw();
}
/* the first time each version opens, unless there was none before it */
function tellUpdated(version) {
  const before = load('version', '');
  if (before === version) return;
  store('version', version);
  if (!before) return;
  oweNews(before);
  flash('updated', 12000, { version });
}
Object.assign(A, {
  updates() { cfg.updates = !cfg.updates; store('cfg', cfg); if (cfg.updates) watchUpdates() },
  lookupdate() { lookForUpdate() },
  peeknews() { isPeekingNews = !isPeekingNews },
  /* the first page of the settings has the new version at its top */
  seechanges() { if (S.note?.k === 'update') next(); S.exp = 'hub'; A.tab('set'); isPeekingNews = true },
  getupdate() { installUpdate() }
});
