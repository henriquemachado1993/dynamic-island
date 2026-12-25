/* What was just captured: copied, cut, turned into a GIF, read or drawn on, and dragged to where it is needed. */

Object.assign(P, {
  scissors: '<circle cx="6.500" cy="7" r="2.500"/><circle cx="6.500" cy="17" r="2.500"/><path d="M8.700 8.500 20 16.500M8.700 15.500 20 7.500"/>',
  gif: '<rect x="3" y="6" width="18" height="12" rx="2.500"/><path d="M9.500 10.500H7.300v3h2.200V12M12.300 10.500v3M15 13.500v-3h2.200M15 12h1.800"/>',
  letters: '<path d="M5 8V5h14v3M12 5v14M9.500 19h5"/>', pen: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>'
});
RANK.captured = 2;
const CAPTURE_SHOWN_MS = 12000, LONGEST_GIF_S = 60, SHORTEST_CUT_S = 1;
/* { made, title, said, busy, cut: { from, to }, strip }: the card on screen */
let taken = null;

function tellCapture(made, title = '') {
  taken = { made, title, said: '', busy: '', cut: null, strip: [] };
  keep(made.path);
  flash('captured', CAPTURE_SHOWN_MS, { path: made.path });
  draw();
}
const captureTitle = ({ made, title }) => title || tr({ photo: 'capture.photo_saved', video: 'capture.video_saved', gif: 'capture.gif_saved' }[made.kind]);
function captureFacts({ kind, w, h, bytes, seconds }) {
  const size = bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : mb(bytes);
  return [kind === 'video' ? fmt(seconds) : '', kind === 'photo' ? `${w} × ${h}` : '', size].filter(Boolean).join(' · ');
}
const captureAct = (act, symbol, name) => `<button data-do="${act}"${taken.busy ? ' disabled' : ''}>${I(symbol)}${tr(name)}</button>`;
const CAPTURE_ACTS = {
  photo: () => captureAct('capcopy', 'copy', 'capture.copy') + captureAct('capwords', 'letters', 'capture.copy_words') + captureAct('capmark', 'pen', 'capture.mark'),
  video: ({ seconds }) => captureAct('capcopy', 'copy', 'capture.copy') + (seconds > SHORTEST_CUT_S ? captureAct('capcut', 'scissors', 'capture.cut') : '') + (seconds <= LONGEST_GIF_S ? captureAct('capgif', 'gif', 'capture.gif') : ''),
  gif: () => captureAct('capcopy', 'copy', 'capture.copy')
};
const cutLine = ({ made, cut, strip }) => `<div class="cut-line">${strip.map(picture => `<img src="${esc(picture)}" alt="">`).join('')}<i class="cut-part" style="left:${cut.from / made.seconds * 100}%;right:${100 - cut.to / made.seconds * 100}%"></i>
  <input type="range" min="0" max="1000" data-in="cutfrom" aria-label="${tr('capture.cut_from')}"><input type="range" min="0" max="1000" data-in="cutto" aria-label="${tr('capture.cut_to')}"></div>
  <div class="r cut-foot"><small class="g num" data-cut>${cutText()}</small><button class="p fix" data-do="capuncut">${tr('check.cancel')}</button><button class="p a fix" data-do="capsavecut"${taken.busy ? ' disabled' : ''}>${tr('capture.save_cut')}</button></div>`;
const cutText = () => tr('capture.cut_part', { from: fmt(taken.cut.from), to: fmt(taken.cut.to), time: fmt(taken.cut.to - taken.cut.from) });

function captureCard() {
  const { made } = taken, place = shelf.indexOf(made.path);
  const picture = made.thumb ? `<img src="${esc(made.thumb)}" alt="">` : I(made.kind === 'photo' ? 'shot' : 'video');
  return `<div class="x capture-card"><div class="r"><span class="capture-thumb"${place < 0 ? '' : ` data-drag="${place}"`} data-tip="${tr('capture.drag')}">${picture}</span><div class="g"><b>${captureTitle(taken)}</b><small>${captureFacts(made)}</small><small aria-live="polite">${esc(taken.busy || taken.said || base(made.path))}</small></div>${bt('capclose', 'x', tr('capture.close'), 'n')}</div>
    ${taken.cut ? cutLine(taken) : `<div class="quick capture-acts">${CAPTURE_ACTS[made.kind](made)}${captureAct('capreveal', 'fold', 'capture.reveal')}</div>`}</div>`;
}
V.captured = () => taken ? captureCard() : '';
/* with the island open it is a line at its edge */
N.captured = () => [I('ok'), captureTitle(taken), esc(base(taken.made.path)), bt('capreveal', 'fold', tr('capture.reveal'), 'sm')];

/* ---------- what each button does ---------- */
/* while something is being done, or chosen, the card waits */
const holdCard = () => { if (S.note?.k === 'captured') { S.note.ms = 0; arm(0) } };
const freeCard = () => { if (S.note?.k === 'captured') { S.note.ms = CAPTURE_SHOWN_MS; arm(CAPTURE_SHOWN_MS) } };
async function workOnCapture(busy, command, given, failed) {
  const card = taken;
  card.busy = tr(busy); card.said = ''; holdCard(); draw();
  const answer = await T_.core.invoke(command, given).then(made => ({ made }), reason => { console.error(command, reason); return null });
  card.busy = '';
  if (!answer) card.said = tr(failed);
  // The user may have closed it, or captured something else, in the meantime.
  if (taken === card) { freeCard(); draw() }
  return answer;
}
async function openCut() {
  const card = taken;
  card.cut = { from: 0, to: card.made.seconds }; holdCard();
  card.strip = await invoke('video_strip', { path: card.made.path }) ?? [];
  if (taken === card) draw();
}
/* a handle never passes the other */
function moveCut(side, share) {
  const { made: { seconds }, cut } = taken, at = share * seconds;
  if (side === 'cutfrom') cut.from = Math.max(0, Math.min(at, cut.to - SHORTEST_CUT_S)); else cut.to = Math.min(seconds, Math.max(at, cut.from + SHORTEST_CUT_S));
}
ranges.cutfrom = () => taken?.cut ? taken.cut.from / taken.made.seconds * 1000 : 0;
ranges.cutto = () => taken?.cut ? taken.cut.to / taken.made.seconds * 1000 : 0;
document.addEventListener('input', e => {
  const side = e.target.dataset.in;
  if ((side !== 'cutfrom' && side !== 'cutto') || !taken?.cut) return;
  moveCut(side, e.target.value / e.target.max);
  e.target.value = ranges[side]();
  const part = view.querySelector('.cut-part'), { cut, made: { seconds } } = taken;
  part.style.left = cut.from / seconds * 100 + '%'; part.style.right = 100 - cut.to / seconds * 100 + '%';
  view.querySelector('[data-cut]').textContent = cutText();
});
Object.assign(A, {
  async capcopy() { if (await workOnCapture('capture.copying', 'copy_capture', { path: taken.made.path }, 'clip.copy_failed')) { taken.said = tr('clip.copied'); draw() } },
  async capwords() {
    const card = taken, answer = await workOnCapture('capture.reading', 'read_words', { path: card.made.path }, 'capture.no_words');
    if (!answer) return;
    if (answer.made.trim()) await invoke('copy_text', { text: answer.made });
    card.said = tr(answer.made.trim() ? 'capture.words_copied' : 'capture.no_words'); draw();
  },
  capmark() { invoke('open_marking', { path: taken.made.path }); taken = null; next() },
  capcut() { openCut() },
  capuncut() { taken.cut = null; freeCard() },
  async capsavecut() {
    const { made, cut } = taken, answer = await workOnCapture('capture.saving', 'cut_video', { path: made.path, start: cut.from, end: cut.to }, 'capture.failed');
    if (answer) tellCapture({ ...answer.made, thumb: answer.made.thumb || made.thumb }, tr('capture.cut_saved'));
  },
  async capgif() {
    const { made } = taken, answer = await workOnCapture('capture.making_gif', 'make_gif', { path: made.path }, 'capture.failed');
    if (answer) tellCapture({ ...answer.made, thumb: made.thumb });
  },
  capreveal() { invoke('reveal_path', { path: taken.made.path }) },
  capclose() { taken = null; next() }
});
listen('marked', made => tellCapture(made));
