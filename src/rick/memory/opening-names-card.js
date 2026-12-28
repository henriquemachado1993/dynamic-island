/* What the user calls each program and site (opening-names.js), in the Memory page. */

const openingNameRow = ({ id, name, opens }) => `<div class="row"><span class="g wrap">${esc(tr('opens.row', { name, opens }))}</span>${bt('opensdrop:' + esc(id), 'trash', tr('names.drop'), 'sm')}</div>`;
const openingNamesCard = () => { const all = openingNames.all().sort((a, b) => b.addedAt - a.addedAt); return `<div class="group-name">${tr('opens.title')}</div><div class="hint">${tr('opens.hint')}</div>` + (all.length ? inCard(all.map(openingNameRow).join('')) : '') };
const { draw: drawMemory } = RICK_PARTS.rickmemory;
RICK_PARTS.rickmemory.draw = () => drawMemory() + (memorySide === 'about' ? openingNamesCard() : '');
A.opensdrop = id => { const dropped = openingNames.find(id); openingNames.remove(id); offerUndo('set', tr('names.dropped'), () => openingNames.put(dropped)) };
