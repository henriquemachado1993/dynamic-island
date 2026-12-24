/* Talking to Rick: the microphone opens with a click, stays open while the conversation goes on, and closes by itself.
   What is heard is written down on this computer (src-tauri/src/rick/voice) and treated as if it had been typed. */

cfg.rick.voice = { minutes: 2, speaks: true, ...cfg.rick.voice };
const saveRickVoice = change => saveRick({ voice: { ...cfg.rick.voice, ...change } });

/* null with the microphone closed, or { stage: 'opening' | 'listening' | 'hearing' | 'writing' | 'speaking', closesAt, hint } */
let rickEars = null;
/* { is_here, can_speak, megabytes } from Rust; `took` is what the last opening measured, in ms */
let rickVoice = null, voiceTook = load('rickvoicetook', null), voiceBroken = '';
async function readRickVoice() { rickVoice = await invoke('rick_voice', { language: locale() }) ?? null; draw() }

const TURNS_COMPUTER_OFF = ['computer.restart', 'computer.shutdown'];
/* a voice may come from the television, so what matters most needs the hand */
const needsClick = ({ items, isDeleting, hasReadOutside, startsAt }) => isDeleting || hasReadOutside || !!startsAt || items.some(({ name }) => TURNS_COMPUTER_OFF.includes(name));

async function openEars() {
  if (rickEars) return;
  rickEars = { stage: 'opening', closesAt: 0, hint: '' }; voiceBroken = '';
  draw();
  if (!await invoke('rick_listen', { minutes: cfg.rick.voice.minutes })) { rickEars = null; await readRickVoice() }
}
function closeEars() { rickEars = null; invoke('rick_quiet'); invoke('rick_deaf') }
const hintEars = text => { if (rickEars) rickEars.hint = text };

/* an order that needs no AI is done at once, and shown like any other answer */
async function doSpoken(text, { name, input }) {
  const { icon, says, run } = ISLAND_ACTIONS[name], [what, detail] = says(input);
  rickTalk = { text, stage: 'done', by: '', acts: [{ icon, what, detail, undo: await run(input) }], ask: null, told: { say: '', by: '', refused: false, fail: null } };
  if (name !== 'tab.open') S.exp = 'rick';
}
function answerAloud(answer) {
  const { ticket } = rickTalk.ask;
  if (answer === 'no') return A.rickanswer(`${ticket},deny`);
  if (needsClick(rickTalk.ask)) return hintEars(tr('rick.voice_click'));
  A.rickanswer(`${ticket},allow`);
}
async function takeSpoken(heard) {
  if (onlyCalled(heard)) return hintEars(tr('rick.voice_yes'));
  const text = cleanSpeech(heard), answer = spokenAnswer(text);
  if (!text) return hintEars(tr('rick.voice_unclear'));
  if (rickTalk?.ask) return answer ? answerAloud(answer) : hintEars(tr('rick.voice_yes_or_no'));
  if (rickBusy()) return answer === 'no' ? A.rickstop() : hintEars(tr('rick.voice_wait'));
  if (answer === 'no') return closeEars();
  if (answer === 'yes') return;
  const order = readCommand(text);
  if (order?.name && !order.fixed && !whyNot(order)) return doSpoken(text, order);
  if (!rickReady()) return hintEars(tr('rick.voice_no_ai', { text }));
  askRick(text, true);
}

/* Said only when he was spoken to, and never over a meeting or a full screen. */
const maySpeak = () => !!rickEars && cfg.rick.voice.speaks && !!rickVoice?.can_speak && !S.covered && !sys?.mic_app;
async function sayAloud(text) {
  if (!text || !maySpeak()) return;
  rickEars.stage = 'speaking'; draw();
  await invoke('rick_say', { text, language: locale() });
  if (rickEars?.stage === 'speaking') rickEars.stage = 'listening';
  draw();
}

const HEARD_FROM_EARS = {
  ready({ took }) { voiceTook = took; store('rickvoicetook', took); if (rickEars) rickEars.stage = 'listening' },
  speaking() { Object.assign(rickEars, { stage: 'hearing', hint: '', closesAt: 0 }) },
  noise() { rickEars.stage = 'listening' },
  writing() { rickEars.stage = 'writing' },
  async said({ text }) { rickEars.stage = 'listening'; await takeSpoken(text) },
  closing({ seconds }) { rickEars.closesAt = Date.now() + seconds * 1000; countEarsDown() },
  stays() { rickEars.closesAt = 0 },
  no_microphone() { hintEars(tr('rick.voice_no_microphone')) },
  broken({ why }) { console.error('rick voice', why); voiceBroken = tr('rick.voice_broken'); showVoicePage() },
  closed() { rickEars = null }
};
const WITHOUT_EARS = ['ready', 'broken', 'closed', 'fetching'];
listen('rick-voice', async told => {
  if (!rickEars && !WITHOUT_EARS.includes(told.kind)) return;
  await HEARD_FROM_EARS[told.kind]?.(told);
  draw();
});
const earsSecondsLeft = () => Math.max(0, Math.ceil((rickEars.closesAt - Date.now()) / 1000));
function countEarsDown() { setTimeout(() => { if (rickEars?.closesAt) { draw(); countEarsDown() } }, 1000) }

/* ---------- how it is shown ---------- */
/* what can be said now, while nothing is being heard */
const mayBeSaid = () => tr(rickTalk?.ask ? needsClick(rickTalk.ask) ? 'rick.voice_click' : 'rick.voice_yes_or_no' : rickBusy() ? 'rick.voice_wait' : 'rick.voice_listening');
const earsText = () => rickEars.stage !== 'listening' ? tr('rick.voice_' + rickEars.stage) : rickEars.hint || (rickEars.closesAt ? tr('rick.voice_closing', { n: earsSecondsLeft() }) : mayBeSaid());
const earsLine = () => rickEars ? `<div class="ears" role="status"><span class="ears-dot is-${rickEars.stage}"></span><small class="g wrap">${esc(earsText())}</small></div>` : '';
const isHearing = () => ['hearing', 'writing'].includes(rickEars?.stage);
const earsButton = () => cfg.rick.on ? bt('rickears', 'mic', tr(rickEars ? 'rick.voice_close' : 'rick.voice_open'), rickEars ? 'lit' : 'dim') : '';
V['c-rick'] = () => C(`<span class="ears-dot is-${rickEars.stage}"></span>${tr('rick.voice_' + rickEars.stage)}<span class="sp"></span>${I('mic')}`);
summary.rick = () => [I('mic'), 'Rick', ''];

function showVoicePage() { S.exp = 'hub'; A.tab('set'); S.sub = 'rickvoice'; TAB_SHOWN.set?.(true) }
A.rickears = async () => {
  if (rickEars) return closeEars();
  if (!rickVoice) await readRickVoice();
  if (!rickVoice?.is_here) { showVoicePage(); return draw() }
  if (S.exp !== 'rick') { rickTalk = rickBusy() ? rickTalk : null; S.exp = 'rick' }
  openEars();
};
