/* The graphics card in the system tab. It is read only while that tab is open. */

let graphics = null;
listen('gpu', reading => { graphics = reading; draw() });
bars.gpu = () => graphics?.usage ?? 0;
bars.vram = () => graphics?.memory_total ? graphics.memory_used / graphics.memory_total * 100 : 0;
values.gpu = () => (graphics?.usage ?? 0) + '%';
values.vram = () => graphics ? `${oneDecimal(graphics.memory_used / GIGABYTE)} / ${Math.round(graphics.memory_total / GIGABYTE)} GB` : '';
const HOT_CARD = 85;
const cardHeat = () => graphics.temperature == null ? '' : `<small${graphics.temperature >= HOT_CARD ? ' class="warned"' : ''}>${graphics.temperature} °C</small>`;
/* one inside the processor has almost no memory of its own to show */
const HAS_MEMORY = 2 * GIGABYTE;
const graphicsRows = () => !graphics ? '' : `<div class="row" data-tip="${esc(graphics.name)}"><span class="k">${tr('system.graphics')}</span><div class="track"><i data-w="gpu"></i></div>${cardHeat()}<span class="lvl">${T('gpu')}</span></div>`
  + (graphics.memory_total >= HAS_MEMORY ? `<div class="row"><span class="k">${tr('system.graphics_memory')}</span><div class="track"><i data-w="vram"></i></div><small>${T('vram')}</small></div>` : '');
