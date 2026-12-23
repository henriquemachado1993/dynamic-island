/* Where the sound comes out: the current device, and a list to change it, in the player, the mixer and the system tab. */

let outputs = [], outputChosenAt = 0;
/* the change comes back as news of its own a moment later */
const CHOSEN_NEWS_MS = 3000;
/* programs that improve the sound put themselves back in front, and pass it on to the device that was chosen */
const TAKEN_BACK_IN_MS = 1200;
const outputJustChosen = () => Date.now() - outputChosenAt < CHOSEN_NEWS_MS;
async function readOutputs() { outputs = await invoke('sound_outputs') ?? []; draw() }

const outputChoice = ({ id, name, current }) => `<button class="row output" data-do="useoutput:${esc(id)}" aria-pressed="${current}"><span class="g">${esc(name)}</span>${current ? I('ok') : ''}</button>`;
const outputName = () => `${I('out')}<span class="g">${esc(sys?.output || tr('sound.no_output'))}</span>`;
const outputNews = () => S.outputRefused ? `<div class="hint">${tr('sound.not_changed')}</div>` : S.outputPasses ? `<div class="hint">${tr('sound.passes', S.outputPasses)}</div>` : '';
/* with a single device there is nothing to choose */
function outputRows() {
  if (outputs.length < 2) return `<div class="row">${outputName()}</div>`;
  return `<button class="row" data-do="pickoutput" aria-expanded="${!!S.pickingOutput}" title="${tr('sound.change')}">${outputName()}${I('more')}</button>`
    + (S.pickingOutput ? outputs.map(outputChoice).join('') + outputNews() : '');
}
const outputCard = () => outputs.length > 1 ? `<div class="card outputs">${outputRows()}</div>` : '';

/* a new device, or one that left, changes the list; the sound may take a moment longer than the device itself */
let outputsTimer = 0;
const outputsChanged = () => { clearTimeout(outputsTimer); outputsTimer = setTimeout(readOutputs, 1500) };
listen('hardware', outputsChanged);

async function lookIfTakenBack(id) {
  await readOutputs();
  const chosen = outputs.find(output => output.id === id), front = outputs.find(({ current }) => current);
  if (!chosen || !front || front === chosen) return;
  S.outputPasses = { device: esc(chosen.name), front: esc(front.name) }; S.pickingOutput = true;
  draw();
}
Object.assign(A, {
  pickoutput() { S.pickingOutput = !S.pickingOutput; S.outputRefused = false; S.outputPasses = null; if (S.pickingOutput) readOutputs() },
  async useoutput(id) {
    if (outputs.find(output => output.id === id)?.current) { S.pickingOutput = false; return }
    outputChosenAt = Date.now();
    S.outputRefused = !await invoke('use_sound_output', { id });
    S.pickingOutput = S.outputRefused;
    readOutputs();
    if (!S.outputRefused) setTimeout(() => lookIfTakenBack(id), TAKEN_BACK_IN_MS);
  }
});
