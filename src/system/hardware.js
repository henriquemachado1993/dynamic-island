/* What is plugged into the computer: a notice when something comes or goes, and the list in the system tab. */

Object.assign(P, {
  usb: '<path d="M12 20V4M9.500 6.500L12 4l2.500 2.500M12 16l-5-3v-3M12 14l5-3V8"/><circle cx="12" cy="20" r="1.500"/><circle cx="7" cy="9" r="1.300"/><path d="M15.700 5.700h2.600v2.600h-2.600z"/>',
  drive: '<rect x="3.500" y="6" width="17" height="12" rx="2.500"/><path d="M3.500 13.500h17M16.500 16h.01M13.500 16h.01"/>', screen: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 20.500h6M12 17v3.500"/>',
  printer: '<path d="M7 9V4h10v5M7 17H4.500V9h15v8H17M7 14h10v6H7z"/>', plugs: '<path d="M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4"/>'
});
Object.assign(KIND_SYMBOLS, { drive: 'drive', camera: 'cam', headset: 'out', microphone: 'mic', audio: 'speaker', printer: 'printer', input: 'mouse', network: 'plugs', monitor: 'screen', bluetooth: 'bt', other: 'usb' });
/* { devices, drives, controllers } from hardware/mod.rs */
let hardware = { devices: [], drives: [], controllers: [] };
const deviceName = ({ name, kind }) => esc(name) || tr('device.' + kind);

/* ---------- notices ---------- */
const SAME_NEWS_MS = 5000, MANY_AT_ONCE = 3, PLAYS_SOUND = ['headset', 'speaker', 'audio'];
let outputToldAt = 0;
/* taken out by the island: Windows still says goodbye once the plug is pulled, and that is no longer news */
const letGo = new Set();
const driveOf = device => hardware.drives.find(drive => drive.device === device.id);
const driveButtons = drive => drive ? `<button class="p fix" data-do="opendrive:${drive.letter}">${tr('drive.open')}</button>${bt('eject:' + drive.letter, 'eject', tr('drive.eject'), 'sm')}` : '';
const severalDevices = (text, devices) => [I('usb'), tr(text, { n: devices.length }), devices.map(deviceName).join(', '), '', 420];
N.plugged = ({ devices }) => {
  if (devices.length > 1) return severalDevices('device.many_came', devices);
  const [device] = devices, text = tr('came.' + device.kind);
  const extra = device.kind === 'drive' ? driveButtons(driveOf(device)) : device.kind === 'gamepad' && hardware.controllers.length === 1 ? controllerCharge(hardware.controllers[0]) : '';
  return [I(KIND_SYMBOLS[device.kind]), esc(device.name) || text, device.name ? text : tr('device.usb'), extra, device.kind === 'drive' ? 440 : 380];
};
N.unplugged = ({ devices }) => {
  if (devices.length > 1) return severalDevices('device.many_left', devices);
  const [device] = devices, text = tr('left.' + device.kind);
  return [I(KIND_SYMBOLS[device.kind]), esc(device.name) || text, device.name ? text : tr('device.usb'), '', 360];
};
/* each on its own, unless a dock brought them all */
const tellDevices = (kind, ms, devices) => devices.length >= MANY_AT_ONCE ? flash(kind, ms, { devices }) : devices.forEach(device => flash(kind, ms, { devices: [device] }));
Object.assign(RANK, { plugged: 1, unplugged: 1, padlow: 2, ejected: 1 });
EACH_COUNTS.add('plugged').add('unplugged');

listen('hardware', reading => { hardware = reading; watchControllers(); watchDrives(); draw() });
listen('plugged', ({ came, left }) => {
  // The sound moving to what was just plugged is the same news twice.
  const soundTold = Date.now() - outputToldAt < SAME_NEWS_MS;
  tellDevices('plugged', 7000, came.filter(device => !(soundTold && PLAYS_SOUND.includes(device.kind))));
  tellDevices('unplugged', 4000, left.filter(device => !letGo.delete(device.id)));
});

/* ---------- controllers ---------- */
/* Xbox ones only tell a level, and the others a percent */
const LOW_CHARGE = 20, LEVELS_LOW = ['empty', 'low'];
const chargeText = level => `<small${LEVELS_LOW.includes(level) ? ' class="warned"' : ''}>${tr('pad.' + level)}</small>`;
const controllerCharge = ({ battery, level, charging }) => (charging ? I('bolt', 1) : '') + (battery != null ? charge(battery) : level ? chargeText(level) : '');
const bluetoothPads = () => (sys?.bluetooth ?? []).filter(device => device.kind === 'gamepad' && device.battery != null).map(({ id, name, battery }) => ({ id, name, battery, level: null, charging: false }));
/* the same Xbox controller may answer in both places: Bluetooth knows the percent */
function controllersWithCharge() {
  const pads = bluetoothPads();
  return [...pads, ...hardware.controllers.filter(({ battery, level }) => battery != null || (level && !pads.length))];
}
const isLow = ({ battery, level, charging }) => !charging && (battery != null ? battery <= LOW_CHARGE : LEVELS_LOW.includes(level));
const lowTold = new Set();
/* once each time it runs low */
function watchControllers() {
  for (const pad of controllersWithCharge()) {
    if (!isLow(pad)) lowTold.delete(pad.id);
    else if (!lowTold.has(pad.id)) { lowTold.add(pad.id); flash('padlow', 9000, pad) }
  }
}
N.padlow = pad => [I('gamepad'), tr('pad.low_battery'), esc(pad.name), controllerCharge(pad), 380];

/* ---------- the list ---------- */
/* what has nothing to say to the user, such as the part of the computer that makes Bluetooth, and what is already among the drives */
const UNLISTED = ['other', 'drive', 'bluetooth'];
const controllerRow = pad => `<div class="row">${I('gamepad')}<span class="g">${esc(pad.name)}</span>${controllerCharge(pad)}</div>`;
function deviceRows() {
  const pads = hardware.controllers.filter(({ battery, level }) => battery != null || level), rows = new Set();
  const known = hardware.devices.filter(({ kind }) => !UNLISTED.includes(kind) && !(kind === 'gamepad' && pads.length));
  for (const device of known) rows.add(`<div class="row">${I(KIND_SYMBOLS[device.kind])}<span class="g">${deviceName(device)}</span><small>${tr(device.name ? 'device.' + device.kind : 'device.usb')}</small></div>`);
  return bluetoothRows() + pads.map(controllerRow).join('') + [...rows].join('');
}
const devicesCard = () => { const rows = deviceRows(); return rows && `<div class="group-title">${tr('device.connected')}</div><div class="card">${rows}</div>` };
