/* Drawing on a captured picture. What is saved is a new file, and the original stays. */

const cfg = (() => { try { return JSON.parse(localStorage.cfg) } catch { return {} } })();
const { core } = window.__TAURI__;
const leave = () => core.invoke('close_marking');
const canvas = document.querySelector('#picture'), ink = canvas.getContext('2d'), tools = document.querySelector('#tools'), desk = document.querySelector('#desk');
const SYMBOLS = {
  pen: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>', arrow: '<path d="M5 19 19 5M10 5h9v9"/>', box: '<rect x="4.500" y="6" width="15" height="12" rx="1.500"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>'
};
const INKS = ['#ff453a', '#ffd60a', '#32d74b', '#0a84ff', '#ffffff', '#000000'];
let picture = null, tool = 'arrow', color = INKS[0], shapes = [], current = null, isSaving = false;

const toolButton = name => `<button class="tool" data-tool="${name}" aria-pressed="${name === tool}" aria-label="${tr('mark.' + name)}" data-tip="${tr('mark.' + name)}"><svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS[name]}</svg></button>`;
function drawTools() {
  tools.innerHTML = Object.keys(MARK_TOOLS).map(toolButton).join('') + '<i class="split"></i>'
    + INKS.map((ink, i) => `<button class="ink" style="--k:${ink}" data-ink="${ink}" aria-pressed="${ink === color}" aria-label="${tr('mark.color', { n: i + 1 })}"></button>`).join('')
    + `<i class="split"></i><button class="tool" data-undo aria-label="${tr('mark.undo')}" data-tip="${tr('mark.undo')} (Ctrl+Z)"${shapes.length ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS.undo}</svg></button><span class="g"></span>`
    + `<button class="word" data-leave>${tr('check.cancel')}</button><button class="word main" data-save${isSaving ? ' disabled' : ''}>${tr('mark.save')}</button>`;
}
function drawPicture() {
  const width = lineWidth(canvas.width, canvas.height);
  ink.drawImage(picture, 0, 0);
  for (const shape of current ? [...shapes, current] : shapes) drawShape(ink, shape, width);
}
function fitPicture() {
  const scale = Math.min(1 / devicePixelRatio, (desk.clientWidth - 32) / canvas.width, (desk.clientHeight - 32) / canvas.height);
  canvas.style.width = canvas.width * scale + 'px'; canvas.style.height = canvas.height * scale + 'px';
}
const placeOf = e => { const box = canvas.getBoundingClientRect(), scale = canvas.width / box.width; return { x: (e.clientX - box.x) * scale, y: (e.clientY - box.y) * scale } };
canvas.addEventListener('pointerdown', e => {
  if (e.button) return;
  canvas.setPointerCapture(e.pointerId);
  current = { tool, color, points: [placeOf(e)] };
});
canvas.addEventListener('pointermove', e => {
  if (!current) return;
  current.points = nextPoints(current.tool, current.points, placeOf(e));
  drawPicture();
});
function endShape() {
  if (!current) return;
  if (isDrawn(current)) shapes.push(current);
  current = null;
  drawPicture(); drawTools();
}
canvas.addEventListener('pointerup', endShape);
canvas.addEventListener('pointercancel', endShape);

function undo() { shapes.pop(); drawPicture(); drawTools() }
async function save() {
  if (isSaving) return;
  isSaving = true; drawTools();
  try { await core.invoke('save_marked', { picture: canvas.toDataURL('image/png').split(',')[1] }); leave() }
  catch (reason) { console.error('mark', reason); isSaving = false; drawTools() }
}
tools.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const { tool: chosen, ink: dipped } = button.dataset;
  if (chosen) tool = chosen; else if (dipped) color = dipped;
  else if ('undo' in button.dataset) return undo(); else if ('save' in button.dataset) return save(); else return leave();
  drawTools();
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'z') undo();
  else if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save() }
  else if (e.key === 'Escape') leave();
});
document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('resize', fitPicture);
async function start() {
  const color = cfg.accdark ?? cfg.acc;
  if (color) document.documentElement.style.setProperty('--acc', color);
  picture = new Image();
  picture.src = await core.invoke('marking_picture');
  await picture.decode();
  canvas.width = picture.naturalWidth; canvas.height = picture.naturalHeight;
  drawTools(); fitPicture(); drawPicture();
  core.invoke('show_marking', { title: tr('mark.title') });
}
start();
