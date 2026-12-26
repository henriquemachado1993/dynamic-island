/* How much of the computer the island and Rick take, a page of the system tab. It is measured only while on screen. */

/* { total, used, parts: [{ role, name, memory, cpu }], card_memory } from footprint/mod.rs; cpu is null in the first reading */
let footprint = null, footprintDisk = null, freeingModel = false;
const footprintFolds = { island: false, rick: true };
const ISLAND_ROLES = ['screen', 'island'], RICK_ROLES = ['hearing', 'voice', 'mind', 'model', 'connection', 'script'];

async function askFootprint(shown) {
  footprint = footprintDisk = null; freeingModel = false;
  invoke('footprint_watch', { wanted: shown });
  if (!shown) return;
  const bytes = await invoke('footprint_disk');
  footprintDisk = bytes; draw();
}
listen('footprint', reading => {
  footprint = reading;
  if (!footprintParts(['model']).length) freeingModel = false;
  draw();
});

/* ---------- numbers ---------- */
const MEGABYTE = 1048576;
/* a model run by another system has nothing here to measure */
const takenText = bytes => !bytes ? '–' : bytes < 1000 * MEGABYTE ? Math.round(bytes / MEGABYTE) + ' MB' : sizeText(bytes);
const effortText = share => share == null ? '…' : (share < 0.05 ? '0' : oneDecimal(share)) + '%';
const footprintParts = roles => footprint.parts.filter(({ role }) => roles.includes(role)).sort((one, other) => roles.indexOf(one.role) - roles.indexOf(other.role));
const memoryOf = parts => parts.reduce((all, { memory }) => all + memory, 0);
const effortOf = parts => parts.some(({ cpu }) => cpu == null) ? null : parts.reduce((all, { cpu }) => all + cpu, 0);

/* ---------- the rows ---------- */
/* the program of an AI has the name of its file, such as "codex-x86_64-pc-windows-msvc" */
const PROGRAMS_OF_MINDS = { agy: 'antigravity', cli_windows_x64: 'antigravity' };
const mindOfProgram = name => PROGRAMS_OF_MINDS[name] ?? name.split('-')[0];
const PART_NAMES = {
  island: () => tr('foot.program'), screen: () => tr('foot.screen'), hearing: () => tr('foot.hearing'), voice: () => tr('foot.voice'),
  mind: ({ name }) => Object.hasOwn(HUNCH_NAMES, name) ? tr('hunch.title') : esc(mindName(mindOfProgram(name))), model: ({ name }) => esc(name), connection: ({ name }) => tr('foot.connection', { name: esc(name) }), script: () => tr('foot.script')
};
const cardLine = () => `<small>Ollama${footprint.card_memory ? ' · ' + tr('foot.on_card', { size: takenText(footprint.card_memory) }) : ''}</small>`;
const takenColumns = parts => `<span class="n">${effortText(effortOf(parts))}</span><span class="n">${takenText(memoryOf(parts))}</span>`;
const partTaken = part => `<div class="taken in"><span>${PART_NAMES[part.role](part)}${part.role === 'model' ? cardLine() : ''}</span>${takenColumns([part])}</div>${part.role === 'model' ? freeModelRow() : ''}`;
const freeModelRow = () => `<div class="row free-model"><span class="g wrap">${tr('foot.leaves')}</span><button class="p fix" data-do="freemodel"${freeingModel ? ' disabled' : ''}>${tr('foot.free')}</button></div>`;
function footprintGroup(who, title, parts) {
  const name = `<span class="of-${who}">${title}</span>`;
  if (!parts.length) return `<div class="taken top">${name}<span class="n none">${tr('foot.nothing')}</span></div>`;
  const isOpen = footprintFolds[who];
  return `<button class="taken top" data-do="footfold:${who}" aria-expanded="${isOpen}">${name}${takenColumns(parts)}${I('more')}</button>`
    + (isOpen ? parts.map(partTaken).join('') : '');
}

/* ---------- the page ---------- */
function footprintSummary(island, rick) {
  const { total, used } = footprint, mine = memoryOf(island) + memoryOf(rick);
  const piece = (who, bytes) => bytes ? `<i class="of-${who}" style="width:${bytes / total * 100}%"></i>` : '';
  return `<div class="foot-sum"><div><b>${takenText(mine)}</b> ${tr('foot.of_memory', { total: Math.round(total / GIGABYTE) + ' GB' })}</div>
    <div class="whole" aria-hidden="true">${piece('island', memoryOf(island))}${piece('rick', memoryOf(rick))}${piece('others', Math.max(0, used - mine))}</div>
    <div class="legend"><span class="of-island">${tr('sys.island')}</span>${rick.length ? '<span class="of-rick">Rick</span>' : ''}<span class="of-others">${tr('foot.others')}</span></div></div>`;
}
function footprintCard() {
  if (!footprint) return `<div class="hint">${tr('foot.measuring')}</div>`;
  const island = footprintParts(ISLAND_ROLES), rick = footprintParts(RICK_ROLES);
  return footprintSummary(island, rick)
    + `<div class="card"><div class="taken head"><span>${tr('foot.part')}</span><span class="n">${tr('foot.processor')}</span><span class="n">${tr('system.memory')}</span></div>`
    + footprintGroup('island', tr('sys.island'), island) + (cfg.rick.on || rick.length ? footprintGroup('rick', 'Rick', rick) : '') + '</div>'
    + (footprintDisk == null ? '' : `<div class="row"><span class="g">${tr('foot.disk')}</span><span>${takenText(footprintDisk)}</span></div>`);
}

async function freeModel() {
  freeingModel = true;
  if (await invoke('footprint_free_model')) return;
  freeingModel = false;
  flash('failed', 5000, { text: tr('foot.free_failed') });
  draw();
}
Object.assign(A, {
  footfold(who) { footprintFolds[who] = !footprintFolds[who] },
  freemodel() { freeModel() }
});
