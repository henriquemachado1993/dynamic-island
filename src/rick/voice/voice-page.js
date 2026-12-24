/* The page where the voice is downloaded, tried, adjusted and taken away. */

const VOICE_MINUTES = [1, 2, 5];
/* over this for three seconds of speech, the wait is felt */
const SLOW_VOICE_MS = 1500;
/* percent while downloading, or null */
let voicePercent = null, voiceFailed = false;
HEARD_FROM_EARS.fetching = ({ percent }) => { if (voicePercent != null) voicePercent = percent };

const voiceSpeed = () => voiceBroken || (voiceTook == null ? '' : tr(voiceTook > SLOW_VOICE_MS ? 'rick.voice_slow' : 'rick.voice_fast', { time: oneDecimal(Math.max(0.1, voiceTook / 1000)) }));
const voiceSummary = () => !rickVoice?.is_here ? tr('rick.off') : tr('rick.voice_minutes', { n: cfg.rick.voice.minutes });
function voiceParts() {
  if (voicePercent != null) return `<div class="card"><div class="row"><span class="g">${tr('rick.voice_getting', { percent: voicePercent })}<span class="bar"><i style="width:${voicePercent}%"></i></span></span><button class="p fix" data-do="voicestop">${tr('check.cancel')}</button></div></div>`;
  if (!rickVoice.is_here) return `<div class="card"><div class="row">${I('mic')}<span class="g">${tr('rick.voice_get')}<small class="wrap">${tr(voiceFailed ? 'rick.voice_get_failed' : 'rick.voice_get_hint', { n: rickVoice.megabytes })}</small></span><button class="p a fix" data-do="voiceget">${tr('rick.voice_download')}</button></div></div>`;
  return `<div class="card"><div class="row">${I(voiceBroken ? 'alert' : 'ok')}<span class="g">${tr('rick.voice_here')}<small class="wrap">${voiceSpeed()}</small></span>${voiceBroken ? `<button class="p fix" data-do="voicehelp">${tr('rick.voice_help')}</button>` : ''}<button class="p fix" data-do="voicetry">${tr('rick.test')}</button></div>
    <button class="row" data-do="voiceremove">${I('trash')}<span class="g">${tr('rick.voice_remove', { n: rickVoice.megabytes })}</span></button></div>`;
}
const voiceMinutes = () => line(tr('rick.voice_silence'), `<div class="seg">${VOICE_MINUTES.map(minutes => `<button data-do="voiceminutes:${minutes}" aria-pressed="${cfg.rick.voice.minutes === minutes}">${minutes} min</button>`).join('')}</div>`);
const voiceAnswers = () => rickVoice.can_speak ? toggle(tr('rick.voice_speaks'), cfg.rick.voice.speaks, 'voicespeaks')
  : `<div class="row"><span class="g">${tr('rick.voice_speaks')}<small class="wrap">${tr('rick.voice_no_voice', { language: tr('language.name') })}</small></span><button class="p fix" data-do="voiceadd">${tr('rick.voice_add')}</button></div>`;
SUB.rickvoice = () => back(tr('rick.voice'), 'rick') + `<div class="hint">${tr('rick.voice_hint')}</div>` + (rickVoice ? voiceParts() + (rickVoice.is_here ? `<div class="card">${voiceMinutes()}${voiceAnswers()}</div><div class="card">${shortcutRow('talk')}</div><div class="hint">${tr('rick.voice_keys')}</div>` : '') : '');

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
  voicespeaks() { saveRickVoice({ speaks: !cfg.rick.voice.speaks }) },
  voiceadd() { invoke('open_voices') },
  voicehelp() { invoke('open_link', { address: 'https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist' }) }
});
