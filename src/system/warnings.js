/* Trouble told before it hurts: a drive almost full, the internet gone, and Windows waiting to be restarted. Each is
   told once, and again only after it was solved. */

Object.assign(P, { offline: '<path d="M4 4l16 16M9.500 16.300a3.700 3.700 0 0 1 5 0M6.500 13a8 8 0 0 1 4-2.200M14.500 11.200a8 8 0 0 1 3 1.800M3.500 9.500a12.500 12.500 0 0 1 4-2.700M11 5.800a12.500 12.500 0 0 1 9.500 3.700M12 19.500h.01"/>' });
Object.assign(RANK, { fulldrive: 2, internet: 2, restart: 2 });

/* ---------- drives ---------- */
/* both have to be true: a tenth of a big drive is still a lot */
const FULL_SHARE = 0.1, FULL_BYTES = 20 * GIGABYTE, SOLVED_AT = 1.5;
let fullTold = new Set(load('fulldrives', []));
const isShort = ({ free, total }, room = 1) => free < Math.min(total * FULL_SHARE, FULL_BYTES) * room;
/* what is taken out and put back is often full on purpose */
const isWatched = ({ place }) => place === 'internal';
function watchDrives() {
  const told = new Set(fullTold), drives = hardware.drives.filter(isWatched);
  for (const drive of drives) if (!isShort(drive, SOLVED_AT)) told.delete(drive.letter);
  const full = drives.find(drive => isShort(drive) && !told.has(drive.letter));
  // Held back by quiet hours, it is still owed.
  if (full && allowed('fulldrive')) { told.add(full.letter); flash('fulldrive', 12000, full) }
  if ([...told].join() === [...fullTold].join()) return;
  fullTold = told; store('fulldrives', [...told]);
}
N.fulldrive = ({ letter, free, total }) => [`<span class="warned">${I('drive')}</span>`, tr('drive.almost_full', { letter }), tr('drive.left', { free: sizeText(free), total: sizeText(total) }), `<button class="p fix" data-do="freespace">${tr('drive.free_up')}</button>`, 460];

/* ---------- internet ---------- */
/* a shorter gap is the network changing, or the computer waking up */
const GONE_FOR_MS = 10000, AWAKE_SLACK_MS = 3000;
let wentAt = 0, goneTold = false, goneTimer = 0, turnedOffAt = 0, lastConnection = null;
function tellOffline() {
  // The clock jumped: the computer slept in the meantime, so the wait starts again.
  if (Date.now() - wentAt > GONE_FOR_MS + AWAKE_SLACK_MS) return waitOffline();
  // Turned off from the island: the user knows.
  if (turnedOffAt && wentAt - turnedOffAt < GONE_FOR_MS) return;
  goneTold = true;
  flash('internet', 9000, { online: false, network: lastConnection.network });
}
function waitOffline() { wentAt = Date.now(); clearTimeout(goneTimer); goneTimer = setTimeout(tellOffline, GONE_FOR_MS) }
function hearConnection(connection) {
  const was = lastConnection;
  lastConnection = connection;
  if (!was || was.online === connection.online) return;
  if (!connection.online) return waitOffline();
  clearTimeout(goneTimer);
  if (goneTold) flash('internet', 6000, { online: true, time: Date.now() - wentAt });
  goneTold = false; turnedOffAt = 0;
}
listen('internet', hearConnection);
const awayText = ms => ms < 60000 ? Math.max(1, Math.round(ms / 1000)) + ' s' : playTime(ms);
N.internet = ({ online, network, time }) => online
  ? [`<span class="good">${I('wifi')}</span>`, tr('net.back'), tr('net.was_gone', { time: awayText(time) }), '', 360]
  : [`<span class="bad">${I('offline')}</span>`, tr('net.gone'), tr(network ? 'net.gone_network' : 'net.gone_all'), '', 400];

/* ---------- restart ---------- */
const RESTART_LOOKED_EVERY_MS = 30 * 60000, RESTART_HOUR = 18, MORNING_HOUR = 9;
async function watchRestart() {
  const pending = await invoke('restart_pending');
  if (!pending) return load('restarttold', false) && store('restarttold', false);
  if (load('restarttold', false) || !allowed('restart')) return;
  store('restarttold', true);
  flash('restart', 12000);
}
/* at the end of the day, or tomorrow morning when that is already past */
function restartTime(now = new Date()) {
  const evening = setClock(now, RESTART_HOUR);
  return +(evening - now > 30 * 60000 ? evening : setClock(addDays(now, 1), MORNING_HOUR));
}
N.restart = () => [I('redo'), tr('restart.waiting'), tr('restart.update'), tabOn('remind') ? `<button class="p fix" data-do="restartlater">${tr('restart.remind', { when: esc(whenText(restartTime())) })}</button>` : '', 500];

function startWarnings() {
  invoke('internet').then(connection => { if (connection) hearConnection(connection) });
  watchRestart();
  setInterval(watchRestart, RESTART_LOOKED_EVERY_MS);
}
Object.assign(A, {
  freespace() { invoke('action', { what: 'storage' }); if (S.note?.k === 'fulldrive') next() },
  restartlater() { newReminder({ title: tr('restart.reminder'), level: 'attention', at: restartTime() }); lookAtReminders(); if (S.note?.k === 'restart') next() }
});
