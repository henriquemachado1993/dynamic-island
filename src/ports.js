/* What the user's own programs serve on this computer, in the system tab of who writes code. */

/* [{ port, process, name, kind, project, can_stop }] from ports/mod.rs */
let ports = [], stopping = 0;
const showsPorts = () => codes();
const pingWhenShown = TAB_SHOWN.sys;
TAB_SHOWN.sys = shown => { pingWhenShown(shown); stopping = 0; invoke('ports_watch', { wanted: shown && showsPorts() }) };
listen('ports', found => { ports = found; draw() });

const PORT_KINDS = { database: 'ports.database', container: 'ports.container' };
const portDetail = ({ kind, project }) => PORT_KINDS[kind] ? tr(PORT_KINDS[kind]) : esc(project);
function portRow(found) {
  const { port, name, kind, can_stop } = found;
  if (stopping === port) return `<div class="row port"><b class="num">${port}</b><span class="g wrap">${tr('ports.stop_ask', { name: esc(name) })}<small class="wrap">${tr('ports.stop_hint')}</small></span><button class="p fix" data-do="stopport:0">${tr('check.cancel')}</button><button class="p a fix" data-do="endport:${port}">${tr('ports.stop')}</button></div>`;
  return `<div class="row port"><b class="num">${port}</b><span class="g">${esc(name)}<small>${portDetail(found)}</small></span>${kind === 'database' ? '' : `<button class="p fix" data-do="openport:${port}">${tr('ports.open')}</button>`}${can_stop ? bt('stopport:' + port, 'x', tr('ports.stop'), 'n sm') : ''}</div>`;
}
const portsCard = () => showsPorts() && ports.length ? `<div class="group-title">${tr('ports.title')}</div><div class="card">${ports.map(portRow).join('')}</div>` : '';
async function endPort(port) {
  const found = ports.find(found => found.port === port);
  stopping = 0;
  if (!found) return;
  if (await invoke('stop_port', { port, process: found.process })) ports = ports.filter(other => other !== found);
  else flash('failed', 5000, { text: tr('ports.stop_failed', { name: esc(found.name) }) });
  draw();
}
Object.assign(A, {
  openport(port) { invoke('open_port', { port: +port }); S.exp = null },
  stopport(port) { stopping = +port },
  endport(port) { endPort(+port) }
});
