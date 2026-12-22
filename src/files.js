/* The shelf (files kept at hand) and the clipboard history. */

Object.assign(P, {
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', zip: '<path d="M5 4h14v16H5zM12 4v2M12 8v2M12 12v2"/><rect x="10.500" y="14" width="3" height="3"/>',
  share: '<path d="M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9h14v-9h-1"/>'
});

/* ---------- shelf ---------- */
const picked = new Set(), thumbs = {};
let zipping = false;
const chosen = () => { const some = shelf.filter(p => picked.has(p)); return some.length ? some : shelf };
async function loadThumb(path) {
  thumbs[path] = '';
  const t = await invoke('thumb', { path });
  if (t) { thumbs[path] = t; draw() }
}
H.shelf = () => {
  const some = shelf.filter(p => picked.has(p)).length, what = some ? some : 'todos';
  shelf.forEach(p => { if (!(p in thumbs)) loadThumb(p) });
  return `${shelf.map((p, i) => `<div class="row file" data-drag="${i}" title="Clique para abrir, arraste para outro app"><span class="ext${thumbs[p] ? ' pic' : ''}" style="${thumbs[p] ? '' : `background:${tint(base(p))}`}" data-do="mark:${i}" role="checkbox" tabindex="0" aria-checked="${picked.has(p)}" title="Selecionar">${thumbs[p] ? `<img src="${esc(thumbs[p])}" alt="">` : esc(ext(base(p)))}</span><span class="g" tabindex="0" data-name="${i}">${esc(base(p))}</span>${bt('reveal:' + i, 'fold', 'Mostrar na pasta', 'n sm')}${bt('remove:' + i, 'x', 'Tirar da bandeja', 'n sm')}</div>`).join('')}
    ${shelf.length ? `<div class="quick four"><div data-drag="all" title="Segure e arraste para outro app">${I('tray')}Arrastar ${what}</div><button data-do="zip"${zipping ? ' disabled' : ''}>${I('zip')}${zipping ? 'Compactando' : 'Compactar'}</button><button data-do="share">${I('share')}Compartilhar</button><button data-do="clearshelf">${I('x')}Tirar ${what}</button></div>` : ''}
    <div class="zone">${shelf.length ? 'Arraste mais arquivos para cá. Clique na miniatura para selecionar.' : 'Arraste arquivos até a ilha para guardá-los'}</div>`;
};
/* dragging a selected file takes the whole selection along */
const dragged = i => i === 'all' ? chosen() : picked.has(shelf[i]) ? chosen() : [shelf[i]];
N.zipped = N.downloaded;
N.failed = d => [I('x'), 'Não deu certo', esc(d.text), '', 380];
Object.assign(A, {
  mark(i) { const p = shelf[i]; if (!picked.delete(p)) picked.add(p) },
  reveal(i) { invoke('reveal_path', { path: shelf[i] }) },
  remove(i) { picked.delete(shelf[i]); shelf.splice(i, 1); store('shelf', shelf) },
  clearshelf() { const gone = chosen(); shelf = shelf.filter(p => !gone.includes(p)); picked.clear(); store('shelf', shelf) },
  async zip() {
    zipping = true;
    const path = await invoke('zip_files', { paths: chosen() });
    zipping = false; picked.clear();
    if (path) { keep(path); flash('zipped', 7000, { paths: [path] }) } else flash('failed', 5000, { text: 'Não consegui compactar. Algum arquivo pode ter mudado de lugar.' });
    draw();
  },
  async share() {
    const ok = await T_.core.invoke('share_files', { paths: chosen() }).then(() => true, e => console.error('share', e));
    if (ok) close(); else flash('failed', 5000, { text: 'O Windows não abriu o painel de compartilhar.' });
  }
});

/* ---------- clipboard: the history dies with the island, pinned items stay ---------- */
let clipId = 0, clipQuery = '';
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const sameClip = (a, b) => a.img ? a.img === b.img : !b.img && a.text === b.text;
let clips = [], pins = load('pins', []).map(p => ({ ...p, u: ++clipId }));
const savePins = () => store('pins', pins.map(({ u, ...p }) => p));
function copied(c) {
  if (!pins.some(p => sameClip(p, c))) clips = [{ ...c, u: ++clipId }, ...clips.filter(x => !sameClip(x, c))].slice(0, 50);
  if (S.exp === 'hub' && S.tab === 'clip') draw();
}
listen('clip', text => copied({ text }));
listen('clip_image', copied);
const clipBy = u => [...pins, ...clips].find(c => c.u === +u);
const clipName = c => c.img ? `Imagem ${c.w} × ${c.h}` : c.text.replace(/\s+/g, ' ').trim();
const clipRow = on => c => `<div class="row"><button class="g txt" data-do="copy:${c.u}" title="Copiar de novo">${c.img ? `<img class="shot" src="${esc(c.thumb)}" alt=""><span>${clipName(c)}</span>` : esc(clipName(c).slice(0, 120))}</button>${bt('pin:' + c.u, 'pin', on ? 'Desafixar' : 'Fixar', `sm ${on ? 'lit' : 'n'}`)}</div>`;
function clipRows() {
  const q = plain(clipQuery.trim()), hit = c => !q || plain(c.img ? clipName(c) : c.text).includes(q);
  const rows = pins.filter(hit).map(clipRow(true)).join('') + clips.filter(hit).map(clipRow(false)).join('');
  return rows || `<div class="zone">${q ? 'Nada encontrado' : 'O que você copiar aparece aqui'}</div>`;
}
H.clip = () => `${pins.length + clips.length ? `<input class="field" data-text="clips" placeholder="Buscar nos copiados" value="${esc(clipQuery)}" autocomplete="off" aria-label="Buscar nos copiados">` : ''}<div class="found">${clipRows()}</div>
  ${pins.length + clips.length ? '<div class="hint">Os fixados ficam salvos neste computador. O resto some ao fechar a Ilha.</div>' : ''}`;
document.addEventListener('input', e => {
  if (e.target.dataset.text !== 'clips') return;
  clipQuery = e.target.value;
  view.querySelector('.found').innerHTML = clipRows();
  // The page already shows this, so leaving the field must not rebuild it under the pointer.
  html = V[key()]();
});
Object.assign(A, {
  async copy(u) {
    const c = clipBy(u), done = c.img ? await invoke('copy_image', { id: c.img }) : (await invoke('copy_text', { text: c.text })) !== undefined;
    S.exp = null;
    if (done) flash('copied', 1600, { text: clipName(c).slice(0, 80) }); else flash('failed', 5000, { text: 'Não consegui copiar de novo.' });
  },
  async pin(u) {
    const c = clipBy(u), on = !pins.includes(c);
    if (c.img && !await invoke('pin_image', { id: c.img, on }) && on) return flash('failed', 5000, { text: 'Não consegui salvar a imagem.' });
    if (on) { pins = [c, ...pins]; clips = clips.filter(x => x !== c) } else { pins = pins.filter(x => x !== c); clips = [c, ...clips] }
    savePins(); draw();
  }
});
