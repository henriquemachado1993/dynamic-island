/* The page where the voice is downloaded, tried, adjusted and taken away. */

const VOICE_MINUTES = [1, 2, 5];
/* over this for three seconds of speech, the wait is felt */
const SLOW_VOICE_MS = 1500;
/* percent while downloading, or null */
let voicePercent = null, voiceFailed = false;
HEARD_FROM_EARS.fetching = ({ percent }) => { if (voicePercent != null) voicePercent = percent };

const voiceSpeed = () => voiceBroken || (voiceTook == null ? '' : tr(voiceTook > SLOW_VOICE_MS ? 'rick.voice_slow' : 'rick.voice_fast', { time: oneDecimal(Math.max(0.1, voiceTook / 1000)) }));
/* what is usually missing is one click away, and tried again when it is there */
function voiceFix() {
  if (S.helperBusy?.helper === 'visual_c') return `<small>${tr('check.installing')}</small>`;
  const test = `<button class="p fix" data-do="voicetry">${tr('rick.test')}</button>`;
  if (!voiceBroken) return test;
  return (S.installFailed === 'visual_c' ? fixButton(fix('helperpage:visual_c', tr('check.open_page'))) : asksFor('visual_c', tr('check.install'))) + test;
}
WHEN_HELPED.push(helper => { if (helper === 'visual_c') { S.sub = 'rickvoice'; A.voicetry(); draw() } });
const inSeconds = ms => oneDecimal(ms / 1000);
const lastTimes = () => voiceTimes ? `<div class="hint">${tr('rick.voice_times', { all: inSeconds(voiceTimes.heard + voiceTimes.ai + voiceTimes.voice), heard: inSeconds(voiceTimes.heard), ai: inSeconds(voiceTimes.ai), voice: inSeconds(voiceTimes.voice) })}</div>` : '';
const voiceSummary = () => !rickVoice?.is_here ? tr('rick.off') : tr('rick.voice_minutes', { n: cfg.rick.voice.minutes });
function voiceParts() {
  if (voicePercent != null) return `<div class="card"><div class="row"><span class="g">${tr('rick.voice_getting', { percent: voicePercent })}<span class="bar"><i style="width:${voicePercent}%"></i></span></span><button class="p fix" data-do="voicestop">${tr('check.cancel')}</button></div></div>`;
  if (!rickVoice.is_here) return `<div class="card"><div class="row">${I('mic')}<span class="g">${tr('rick.voice_get')}<small class="wrap">${tr(voiceFailed ? 'rick.voice_get_failed' : 'rick.voice_get_hint', { n: rickVoice.megabytes })}</small></span><button class="p a fix" data-do="voiceget">${tr('rick.voice_download')}</button></div></div>`;
  return `<div class="card"><div class="row">${I(voiceBroken ? 'alert' : 'ok')}<span class="g">${tr('rick.voice_here')}<small class="wrap">${voiceSpeed()}</small></span>${voiceFix()}</div>${voiceBroken ? confirmsFor(helperTerms('visual_c')) : ''}
    <button class="row" data-do="voiceremove">${I('trash')}<span class="g">${tr('rick.voice_remove', { n: rickVoice.megabytes })}</span></button></div>`;
}
const voiceMinutes = () => line(tr('rick.voice_silence'), `<div class="seg">${VOICE_MINUTES.map(minutes => `<button data-do="voiceminutes:${minutes}" aria-pressed="${cfg.rick.voice.minutes === minutes}">${minutes} min</button>`).join('')}</div>`);
const voicePace = () => `<div class="row"><span class="g">${tr('rick.voice_pace')}<small class="wrap">${tr('rick.voice_pace_' + cfg.rick.voice.pace + '_hint')}</small></span><div class="seg">${VOICE_PACES.map(pace => `<button data-do="voicepace:${pace}" aria-pressed="${cfg.rick.voice.pace === pace}">${tr('rick.voice_pace_' + pace)}</button>`).join('')}</div></div>`;
const interruptsHint = () => tr(cfg.rick.voice.interrupts !== 'headphones' ? `rick.voice_interrupts_${cfg.rick.voice.interrupts}_hint` : rickVoice.has_headphones ? 'rick.voice_interrupts_headphones_hint' : 'rick.voice_no_headphones');
const voiceInterrupts = () => `<div class="row"><span class="g">${tr('rick.voice_interrupts')}<small class="wrap">${interruptsHint()}</small></span><div class="seg">${INTERRUPTS.map(when => `<button data-do="voiceinterrupts:${when}" aria-pressed="${cfg.rick.voice.interrupts === when}">${tr('rick.voice_interrupts_' + when)}</button>`).join('')}</div></div>`;
const voiceAnswers = () => rickVoice.can_speak ? toggle(tr('rick.voice_speaks'), cfg.rick.voice.speaks, 'voicespeaks')
  : `<div class="row"><span class="g">${tr('rick.voice_speaks')}<small class="wrap">${tr('rick.voice_no_voice', { language: tr('language.name') })}</small></span><button class="p fix" data-do="voiceadd">${tr('rick.voice_add')}</button></div>`;
SUB.rickvoice = () => back(tr('rick.voice'), 'rick') + `<div class="hint">${tr('rick.voice_hint')}</div>` + (rickVoice ? voiceParts() + (rickVoice.is_here ? `<div class="card">${voicePace()}${voiceMinutes()}${voiceAnswers()}${cfg.rick.voice.speaks ? voiceInterrupts() : ''}</div>${cfg.rick.voice.speaks ? intoRow('rickspeech', 'vol', tr('speech.title'), speechSummary()) : ''}${lastTimes()}<div class="card">${shortcutRow('talk')}</div><div class="hint">${tr('rick.voice_keys')}</div>` : '') : '');

Object.assign(A, {
  async voiceget() {
    voicePercent = 0; voiceFailed = false;
    const why = await invoke('rick_voice_get');
    voicePercent = null; voiceFailed = !!why && why !== 'stopped';
    await readRickVoice();
    if (!why) A.voicetry();
  },
  voicestop() { invoke('rick_voice_stop_getting') },
  voicetry() { voiceTook = null; voiceBroken = ''; invoke('rick_voice_try') },
  async voiceremove() { if (rickEars) closeEars(); await invoke('rick_voice_remove'); voiceTook = null; voiceBroken = ''; readRickVoice() },
  voiceminutes(minutes) { saveRickVoice({ minutes: +minutes }) },
  voicepace(pace) { saveRickVoice({ pace }) },
  voiceinterrupts(interrupts) { saveRickVoice({ interrupts }) },
  voicespeaks() { saveRickVoice({ speaks: !cfg.rick.voice.speaks }) },
  voiceadd() { invoke('open_voices') }
});
