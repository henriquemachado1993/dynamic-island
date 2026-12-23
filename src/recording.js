/* A video being recorded: closed, the island is its clock; open, it pauses, stops or throws it away. */

Object.assign(P, { trash: '<path d="M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13"/>', stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="2"/>' });
/* { from, pausedAt, lost, mic, reach, title, isSaving, tick } */
let tape = null;
const tapeTime = (now = Date.now()) => tape ? Math.max(0, (tape.pausedAt ?? now) - tape.from - tape.lost) / 1000 : 0;
values.tape = () => fmt(tapeTime());

async function startRecording(reach = captureChoice('reach')) {
  const quality = captureChoice('quality'), mic = captureChoice('mic');
  const started = await tryCapture('start_recording', { wishes: { cursor: captureChoice('cursor'), clicks: captureChoice('clicks'), sound: captureChoice('sound'), microphone: mic, fps: +captureChoice('fps'), tallest: quality === 'whole' ? null : +quality } });
  const title = chosenTitle;
  forgetChoosing();
  if (started) tape = { from: Date.now(), pausedAt: null, lost: 0, mic, reach, title, isSaving: false, tick: setInterval(paint, 500) };
  else invoke('leave_choosing');
  draw();
}
async function endRecording(keep = true) {
  if (!tape || tape.isSaving) return;
  if (!tape.pausedAt) tape.pausedAt = Date.now();
  tape.isSaving = true; clearInterval(tape.tick); draw();
  const answer = await tryCapture('stop_recording', { naming: captureNaming('capture.video_name'), keep, copy: captureChoice('copy') });
  tape = null;
  if (S.exp === 'rec') S.exp = null;
  if (answer?.made) tellCapture(answer.made); else draw();
}
function pauseRecording() {
  if (!tape || tape.isSaving) return;
  const on = !tape.pausedAt;
  if (on) tape.pausedAt = Date.now(); else { tape.lost += Date.now() - tape.pausedAt; tape.pausedAt = null }
  tape.asksDrop = false;
  invoke('pause_recording', { on });
}
listen('recording', news => {
  if (news === 'ended') return endRecording();
  if (tape) tape.mic = false;
  keepCaptureChoice('mic', false);
  flash('failed', 6000, { text: tr('capture.no_mic') });
  draw();
});

/* ---------- on the island ---------- */
const tapeDot = () => `<span class="tape-dot${tape?.pausedAt ? ' still' : ''}"></span>`;
const tapeDoing = () => tr(tape.isSaving ? 'capture.saving' : tape.pausedAt ? 'now.paused' : 'capture.recording');
const tapeWhat = () => tape.title ? esc(tape.title) : lowerFirst(tr('capture.' + tape.reach));
V['c-rec'] = () => C(`${tapeDot()}${T('tape')}<span class="sp"></span>${tape.isSaving ? tr('capture.saving') : I(tape.pausedAt ? 'pause' : tape.mic ? 'mic' : 'video', !!tape.pausedAt)}`);
/* throwing it away cannot be undone, so it asks */
const dropQuestion = () => `<div class="x"><div class="r"><div class="g"><b>${tr('capture.drop_ask')}</b><small>${tr('capture.drop_hint')}</small></div><button class="p fix" data-do="tapekeep">${tr('check.cancel')}</button><button class="p stop fix" data-do="tapedrop">${tr('capture.drop')}</button></div></div>`;
V['x-rec'] = () => !tape ? '' : tape.asksDrop ? dropQuestion()
  : `<div class="x"><div class="r">${tapeDot()}<div class="g"><b>${T('tape')}</b><small>${tapeDoing()} · ${tapeWhat()}</small></div>${tape.isSaving ? '' : `${bt('tapemic', tape.mic ? 'mic' : 'micx', tr(tape.mic ? 'capture.mic_off' : 'capture.mic_on'), tape.mic ? 'lit' : 'dim')}${bt('tapepause', tape.pausedAt ? 'play' : 'pause', tr(tape.pausedAt ? 'common.resume' : 'common.pause'), '', 1)}${bt('tapeask', 'trash', tr('capture.drop'))}<button class="p stop fix" data-do="tapestop">${tr('capture.stop')}</button>`}</div></div>`;
summary.rec = () => [tapeDot(), tapeDoing(), T('tape')];

Object.assign(A, {
  tapestop() { endRecording() },
  tapepause() { pauseRecording() },
  tapemic() { tape.mic = !tape.mic; invoke('recording_microphone', { on: tape.mic }) },
  tapeask() { tape.asksDrop = true },
  tapekeep() { tape.asksDrop = false },
  tapedrop() { endRecording(false) }
});

/* what was being recorded when the computer turned off */
async function recoverRecording() {
  const made = await invoke('recover_recording', { naming: captureNaming('capture.video_name') });
  if (made) tellCapture(made, tr('capture.recovered'));
}
