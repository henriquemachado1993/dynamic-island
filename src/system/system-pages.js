/* The system tab, one short page at a time: a summary with what needs attention, the internet, what is connected and,
   for who writes code, the ports in use, and what the island itself takes. */

let sysPage = 'summary';
/* what is read only while its page is on screen */
const SYS_PAGE_SHOWN = { net: shown => askPing(shown), ports: shown => askPorts(shown), island: shown => askFootprint(shown) };
const sysPages = () => [['summary', 'sys.summary'], ['net', 'net.title'], ['devices', 'sys.devices'], ...(codes() ? [['ports', 'sys.ports']] : []), ['island', 'sys.island']];
/* the ports page goes away for who stops writing code */
const sysPageInView = () => sysPages().some(([page]) => page === sysPage) ? sysPage : 'summary';

/* ---------- what needs attention ---------- */
const alertRow = (symbol, title, detail) => `<button class="row alert" data-do="syspage:devices"><span class="warned">${I(symbol)}</span><span class="g">${title}<small>${detail}</small></span>${I('more')}</button>`;
const fullDrives = () => hardware.drives.filter(({ free, total }) => 1 - free / total > ALMOST_FULL);
const driveAlert = ({ letter, name, place, free, total }) => alertRow('drive', tr('sys.drive_full', { name: `${esc(name) || tr(DRIVE_NAMES[place])} ${letter}` }), tr('drive.free', { free: sizeText(free), total: sizeText(total) }));
/* controllers answer in two places; the rest only through Bluetooth */
const lowDevices = () => [...controllersWithCharge(), ...(sys?.bluetooth ?? []).filter(({ kind }) => kind !== 'gamepad')].filter(isLow);
const batteryAlert = ({ name, kind = 'gamepad', battery, level }) => alertRow(KIND_SYMBOLS[kind], tr('sys.low_battery', { name: esc(name) }), battery != null ? battery + '%' : tr('pad.' + level));
function alertsCard() {
  const rows = [...fullDrives().map(driveAlert), ...lowDevices().map(batteryAlert)].join('');
  return rows && `<div class="card">${rows}</div>`;
}

/* ---------- the pages ---------- */
const meterRow = ([key, name]) => `<div class="row"><span class="k">${name}</span><div class="track"><i data-w="${key}"></i></div><span class="lvl">${T(key)}</span></div>`;
const batteryRow = () => sys?.battery != null ? `<div class="row">${I('bolt')}<span class="g">${tr(sys.charging ? 'battery.name_charging' : 'battery.name')}</span>${T('bat')}</div>` : '';
const metersCard = () => `<div class="card meters">${[['cpu', 'CPU'], ['ram', tr('system.memory')]].map(meterRow).join('')}${graphicsRows()}${batteryRow()}</div>`;
const soundCard = () => `<div class="card"><div class="row">${bt('cmd:mute', sys?.muted ? 'mute' : 'vol', tr('common.mute'), 'n sm')}${rng('vol', tr('common.volume'))}<span class="lvl">${T('vol')}</span></div>
  ${outputRows()}</div>`;
const nothing = text => `<div class="zone">${tr(text)}</div>`;
const SYS_VIEWS = {
  summary: () => alertsCard() + metersCard() + soundCard(),
  net: () => networkCard(),
  devices: () => drivesCard() + devicesCard() || nothing('sys.no_devices'),
  ports: () => portsCard() || nothing('sys.no_ports'),
  island: () => footprintCard()
};
const sysPicker = page => `<div class="seg sys-pages">${sysPages().map(([name, text]) => `<button data-do="syspage:${name}" aria-pressed="${name === page}">${tr(text)}</button>`).join('')}</div>`;
H.sys = () => sysPicker(sysPageInView()) + SYS_VIEWS[sysPageInView()]();

/* ---------- moving between them ---------- */
function openSysPage(page) {
  if (page === sysPage) return;
  SYS_PAGE_SHOWN[sysPage]?.(false); SYS_PAGE_SHOWN[page]?.(true);
  sysPage = page;
}
/* leaving the tab stops its readings, and the next visit starts at the summary */
TAB_SHOWN.sys = shown => {
  SYS_PAGE_SHOWN[sysPage]?.(shown);
  if (!shown) sysPage = 'summary';
};
PAGE_INSIDE.sys = () => sysPage;
LEAVE_PAGE.sys = () => {
  if (sysPage === 'summary') return false;
  openSysPage('summary');
  return true;
};
A.syspage = openSysPage;
