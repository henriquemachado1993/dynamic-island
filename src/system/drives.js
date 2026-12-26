/* Every drive of the computer: what is free, a click to open it, and a button to take out the ones that can be. */

Object.assign(P, { eject: '<path d="M12 5l7 8.500H5zM5 18.500h14"/>' });
const GIGABYTE = 1073741824, ALMOST_FULL = 0.9;
const sizeText = bytes => bytes >= 1024 * GIGABYTE ? oneDecimal(bytes / 1024 / GIGABYTE) + ' TB' : bytes >= 10 * GIGABYTE ? Math.round(bytes / GIGABYTE) + ' GB' : oneDecimal(bytes / GIGABYTE) + ' GB';
/* the letter being let go */
let ejecting = '';

const DRIVE_NAMES = { internal: 'drive.internal', external: 'drive.external', network: 'drive.network' };
function driveRow({ letter, name, free, total, place, device }) {
  const used = 1 - free / total;
  const button = device ? bt('eject:' + letter, 'eject', tr('drive.eject'), 'n sm') : '';
  return `<div class="row drive-row"><button class="g" data-do="opendrive:${letter}" data-tip="${tr('drive.open')}"><span class="r"><b class="g">${esc(name) || tr(DRIVE_NAMES[place])} <i>${letter}</i></b><small>${ejecting === letter ? tr('drive.ejecting') : tr('drive.free', { free: sizeText(free), total: sizeText(total) })}</small></span><span class="track"><i style="width:${Math.round(used * 100)}%${used > ALMOST_FULL ? ';background:var(--warn,#ffb02e)' : ''}"></i></span></button>${button}</div>`;
}
const drivesCard = () => hardware.drives.length ? `<div class="group-title">${tr('drive.title')}</div><div class="card">${hardware.drives.map(driveRow).join('')}</div>` : '';

const EJECTED = { done: ['ok', 'drive.ejected', 'drive.ejected_hint'], busy: ['alert', 'drive.busy', 'drive.busy_hint'], failed: ['alert', 'drive.eject_failed', 'drive.busy_hint'] };
N.ejected = ({ result, name }) => { const [symbol, title, hint] = EJECTED[result]; return [I(symbol), tr(title, { name }), tr(hint), '', 400] };
async function ejectDrive(letter) {
  const drive = hardware.drives.find(drive => drive.letter === letter);
  if (!drive || ejecting) return;
  ejecting = letter; letGo.add(drive.device); draw();
  const result = await invoke('eject', { letter }) ?? 'failed';
  ejecting = '';
  if (result !== 'done') letGo.delete(drive.device);
  flash('ejected', 7000, { result, name: esc(drive.name) || letter });
  draw();
  return result;
}
Object.assign(A, {
  opendrive(letter) { invoke('open_drive', { letter }); if (S.note?.k === 'plugged') next(); S.exp = null },
  eject(letter) { ejectDrive(letter); if (S.note?.k === 'plugged') next() }
});
