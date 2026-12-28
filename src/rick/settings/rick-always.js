/* What the user chose with "Always allow" on a question. Rust keeps it and decides when it counts (always.rs): this only
   shows it, and takes it back. */

let alwaysRules = [];
const RADIO_NAMES = { wifi: 'Wi-Fi', bluetooth: 'Bluetooth' };
/* "Make files in Downloads" */
function alwaysText({ action, place }) {
  const [from, to = ''] = place.split(' > ').map(folderText);
  return tr('always.' + action, { place: RADIO_NAMES[place] ?? from, to });
}
const alwaysRow = (rule, at) => `<div class="row"><span class="g wrap">${esc(alwaysText(rule))}</span>${bt('alwaysdrop:' + at, 'trash', tr('always.drop'), 'sm')}</div>`;
const alwaysCard = () => alwaysRules.length ? `<div class="group-name">${tr('always.title')}</div><div class="hint">${tr('always.hint')}</div>${inCard(alwaysRules.map(alwaysRow).join(''))}` : '';
async function readAlways() { alwaysRules = await invoke('rick_always') ?? []; draw() }

const { draw: drawModes, opens: openModes } = RICK_PARTS.rickask;
Object.assign(RICK_PARTS.rickask, { opens() { openModes(); readAlways() }, draw: () => drawModes() + alwaysCard() });
A.alwaysdrop = async at => { alwaysRules = await invoke('rick_always_forget', { rule: alwaysRules[+at] }) ?? []; draw() };
