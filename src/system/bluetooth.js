/* A Bluetooth device just connected: its name and, when it tells Windows, its battery. */

Object.assign(P, {
  speaker: '<rect x="6" y="3" width="12" height="18" rx="2.500"/><circle cx="12" cy="14.500" r="3"/><path d="M12 7.500h.01"/>',
  keyboard: '<rect x="3" y="7" width="18" height="11" rx="2"/><path d="M7 11h.01M10.500 11h.01M14 11h.01M17 11h.01M8 14.500h8"/>',
  mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>',
  gamepad: '<path d="M7 7h10a4 4 0 0 1 4 4l.500 5a2 2 0 0 1-3.500 1.500L16 15H8l-2 2.500A2 2 0 0 1 2.500 16l.500-5a4 4 0 0 1 4-4zM8 9.500v3M6.500 11h3M16 11h.01"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
  bt: '<path d="M7 7.500l10 9L12 21V3l5 4.500-10 9"/>'
});
const KIND_SYMBOLS = { headphones: 'out', speaker: 'speaker', keyboard: 'keyboard', mouse: 'mouse', gamepad: 'gamepad', phone: 'phone', other: 'bt' };
const charge = n => n == null ? '' : `<span class="btl" style="--accink:${n <= 20 ? 'var(--bad,#ff5a4d)' : 'var(--good,#32d74b)'}"><svg class="ring" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="10" stroke-dasharray="62.8" style="stroke-dashoffset:${62.8 * (1 - n / 100)}"/></svg>${n}%</span>`;

const joined = {};
/* The battery often arrives a few seconds after the connection, so the notice reads the live device. */
N.bt = d => { const now = sys?.bluetooth.find(b => b.id === d.id) ?? d; return [I(KIND_SYMBOLS[now.kind]), esc(now.name), tr('bluetooth.' + now.kind), charge(now.battery), 380] };
/* a weak signal comes back by itself: gone is gone for a while */
const GONE_AFTER_MS = 8000;
function tellGone(device) {
  if (!sys.bluetooth.some(({ id }) => id === device.id)) flash('unplugged', 4000, { devices: [device] });
}
function watchBluetooth(old, now) {
  for (const device of old) if (!now.some(({ id }) => id === device.id)) setTimeout(tellGone, GONE_AFTER_MS, device);
  for (const d of now) {
    if (old.some(o => o.id === d.id)) continue;
    // A weak signal drops and returns: that is not a new connection.
    if (!(Date.now() - joined[d.id] < 20000)) flash('bt', 6000, d);
    joined[d.id] = Date.now();
  }
}
/* The sound moving to something that just connected is the same news twice. */
const sameNews = output => allowed('bt') && sys.bluetooth.some(d => Date.now() - joined[d.id] < 15000 && output.includes(d.name));
const bluetoothRows = () => (sys?.bluetooth ?? []).map(d => `<div class="row">${I(KIND_SYMBOLS[d.kind])}<span class="g">${esc(d.name)}</span>${charge(d.battery) || `<small>${tr('bluetooth.no_battery')}</small>`}</div>`).join('');
