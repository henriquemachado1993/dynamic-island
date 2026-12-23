/* Where the sound comes out: the current device and a list to change it, with the volumes and in the system tab. */

let outputs = [], outputChosenAt = 0;
/* the change comes back as news of its own a moment later */
const CHOSEN_NEWS_MS = 3000, TAKEN_BACK_IN_MS = 1200;
const outputJustChosen = () => Date.now() - outputChosenAt < CHOSEN_NEWS_MS;
async function readOutputs() { outputs = await invoke('sound_outputs') ?? []; draw() }

/* ---------- names ---------- */
/* "Speakers (Realtek(R) Audio)": the first part is often the same for all, and then the one in brackets tells them apart */
const SAME_FOR_ALL = /^(speakers?|headphones?|headset|earphone|digital output|alto-?falantes?|fones? de ouvido|saída digital)( \d+)?$/i;
function outputTitle(name) {
  const [, outside, inside] = name.replace(/\((R|TM|C)\)/gi, '').match(/^(.+?)\s*\((?:\d+-\s*)?(.+)\)$/) ?? [];
  if (!inside) return { title: name, detail: '' };
  return SAME_FOR_ALL.test(outside) ? { title: inside, detail: outside } : { title: outside, detail: inside };
}
const OUTPUT_SYMBOLS = { headphones: 'out', screen: 'screen', speakers: 'speaker' };
/* NVIDIA Broadcast says it is a screen; a real one goes by the name of its model */
const outputSymbol = ({ name, kind }) => OUTPUT_SYMBOLS[kind === 'screen' && SAME_FOR_ALL.test(outputTitle(name).detail) ? 'speakers' : kind];

/* ---------- which one is heard ---------- */
/* FxSound improves the sound: it always goes back to the front and plays on the device that was chosen */
const PASSES_ON = /fxsound/i;
let passedOn = null;
const frontOutput = () => outputs.find(({ current }) => current);
const heardOutput = () => passedOn?.front === frontOutput()?.id && outputs.find(({ id }) => id === passedOn?.to) || frontOutput();
function outputNow() {
  const heard = heardOutput(), front = frontOutput();
  if (!heard) return { symbol: 'out', title: tr('sound.output'), detail: esc(sys?.output || tr('sound.no_output')) };
  const { title } = outputTitle(heard.name), through = heard === front ? '' : outputTitle(front.name).title;
  return { symbol: outputSymbol(heard), title: tr('sound.output'), detail: through ? tr('sound.through', { device: esc(title), program: esc(through) }) : esc(title) };
}

/* ---------- how it is shown ---------- */
const outputText = (title, detail) => `<span class="g">${title}${detail ? `<small>${detail}</small>` : ''}</span>`;
function outputChoice(output) {
  const { title, detail } = outputTitle(output.name), heard = output === heardOutput();
  return `<button class="row output" data-do="useoutput:${esc(output.id)}" aria-pressed="${heard}">${I(outputSymbol(output))}${outputText(esc(title), SAME_FOR_ALL.test(detail) ? '' : esc(detail))}${heard ? I('ok') : ''}</button>`;
}
const outputTrouble = () => S.outputTrouble ? `<div class="hint">${S.outputTrouble}</div>` : '';
/* with a single device there is nothing to choose */
function outputRows() {
  const { symbol, title, detail } = outputNow(), now = `${I(symbol)}${outputText(title, detail)}`;
  if (outputs.length < 2) return `<div class="row output-now">${now}</div>`;
  return `<button class="row output-now" data-do="pickoutput" aria-expanded="${!!S.pickingOutput}" title="${tr('sound.change')}">${now}${I('more')}</button>`
    + (S.pickingOutput ? `<div class="output-list">${outputs.map(outputChoice).join('')}</div>` : '') + outputTrouble();
}
const outputCard = () => `<div class="card outputs">${outputRows()}</div>`;

/* ---------- changing it ---------- */
/* a new device, or one that left, changes the list; the sound may take a moment longer than the device itself */
let outputsTimer = 0;
const outputsChanged = () => { clearTimeout(outputsTimer); outputsTimer = setTimeout(readOutputs, 1500) };
listen('hardware', outputsChanged);

async function lookIfTakenBack(id) {
  await readOutputs();
  const chosen = outputs.find(output => output.id === id), front = frontOutput();
  if (!chosen || !front || front === chosen) return;
  if (PASSES_ON.test(front.name)) passedOn = { to: id, front: front.id };
  else S.outputTrouble = tr('sound.taken_back', { program: esc(outputTitle(front.name).title) });
  draw();
}
const closeOutputs = () => { S.pickingOutput = false; S.outputTrouble = '' };
Object.assign(A, {
  pickoutput() { const open = !S.pickingOutput; closeOutputs(); S.pickingOutput = open; if (open) readOutputs() },
  async useoutput(id) {
    if (heardOutput()?.id === id) return closeOutputs();
    outputChosenAt = Date.now();
    const changed = await invoke('use_sound_output', { id });
    closeOutputs();
    if (!changed) { S.outputTrouble = tr('sound.not_changed'); S.pickingOutput = true; return readOutputs() }
    // Shown at once, before a program such as FxSound has taken the front back.
    outputs = outputs.map(output => ({ ...output, current: output.id === id })); passedOn = null; draw();
    setTimeout(() => lookIfTakenBack(id), TAKEN_BACK_IN_MS);
  }
});
