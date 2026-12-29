/* The part of the settings about hearing: what it needs is downloaded, tried and taken away, and how Rick waits is chosen. */

const VOICE_MINUTES = [1, 2, 5];
/* over this for three seconds of speech, the wait is felt */
const SLOW_VOICE_MS = 1500;
/* percent while downloading, or null */
let voicePercent = null, voiceFailed = false;
HEARD_FROM_EARS.fetching = ({ percent }) => { if (voicePercent != null) voicePercent = percent };

const voiceSpeed = () => voiceBroken || (voiceTook == null ? '' : tr(voiceTook > SLOW_VOICE_MS ? 'rick.voice_slow' : 'rick.voice_fast', { time: oneDecimal(Math.max(0.1, voiceTook / 1000)) }));
/* what is usually missing is one click away, and tried again when it is there */
function voiceFix() {
  const doing = helperDoing('visual_c');
  if (doing) return `<small>${tr('check.' + doing)}</small>`;
  const test = `<button class="p fix" data-do="voicetry">${tr('rick.test')}</button>`;
  if (!voiceBroken) return test;
  return (installFailed('visual_c') ? fixButton(fix('helperpage:visual_c', tr('check.open_page'))) : asksFor('visual_c', tr('check.install'))) + test;
}
WHEN_HELPED.push(helper => { if (helper === 'visual_c') { S.sub = 'rickhear'; A.voicetry(); draw() } });
const inSeconds = ms => oneDecimal(ms / 1000);
/* where the time of the last answer went */
const timeParts = () => ['heard', 'ai', 'voice'].map(part => [part, voiceTimes[part]]);
const timeBar = () => `<div class="folded"><div class="spent">${timeParts().map(([part, took]) => `<i class="${part}" style="flex:${Math.max(took, 1)}"></i>`).join('')}</div><div class="spent-key">${timeParts().map(([part, took]) => `<span class="${part}">${tr('rick.time_' + part, { time: inSeconds(took) })}</span>`).join('')}</div></div>`;
const lastTimes = () => voiceTimes ? foldRow('times', tr('rick.times'), tr('rick.times_all', { time: inSeconds(voiceTimes.heard + voiceTimes.ai + voiceTimes.voice) }), timeBar) : '';

const hearingProgress = () => `${tr('rick.voice_getting', { percent: voicePercent })}<span class="bar"><i style="width:${voicePercent}%"></i></span>`;
const hearingSummary = () => voicePercent != null ? tr('rick.voice_getting', { percent: voicePercent }) : voiceBroken || (rickVoice ? tr(rickVoice.is_here ? 'rick.voice_here' : 'rick.voice_size', { n: rickVoice.megabytes }) : '');
function hearingRow() {
  const { is_here, megabytes } = rickVoice;
  if (voicePercent != null) return rowSaying(hearingProgress(), '', fixButton(fix('voicestop', tr('check.cancel'))));
  // One download at a time: they are stopped together.
  if (!is_here) return rowSaying(tr('rick.voice_get'), tr(voiceFailed ? 'rick.voice_get_failed' : 'rick.voice_get_hint', { n: megabytes }), speechFetching ? '' : fixButton(fix('voiceget', tr('rick.voice_download')), 'a'), I('mic'));
  if (isDeleting('hearing')) return deleteRow('voiceremove', tr('rick.delete_ask', { n: megabytes }), tr('rick.voice_delete_hint'));
  return rowSaying(tr('rick.voice_here'), voiceSpeed(), voiceFix() + deleteButton('hearing', tr('rick.voice_remove', { n: megabytes })), I(voiceBroken ? 'alert' : 'ok')) + (voiceBroken ? confirmsFor(helperTerms('visual_c')) : '');
}
const interruptsHint = () => tr(cfg.rick.voice.interrupts !== 'headphones' ? `rick.voice_interrupts_${cfg.rick.voice.interrupts}_hint` : rickVoice.has_headphones ? 'rick.voice_interrupts_headphones_hint' : 'rick.voice_no_headphones');
const voicePace = () => rowSaying(tr('rick.voice_pace'), tr(`rick.voice_pace_${cfg.rick.voice.pace}_hint`), choiceOf('voicepace', VOICE_PACES.map(pace => [pace, tr('rick.voice_pace_' + pace)]), cfg.rick.voice.pace));
const voiceInterrupts = () => rowSaying(tr('rick.voice_interrupts'), interruptsHint(), choiceOf('voiceinterrupts', INTERRUPTS.map(when => [when, tr('rick.voice_interrupts_' + when)]), cfg.rick.voice.interrupts));
const voiceMinutes = () => rowSaying(tr('rick.voice_silence'), tr('rick.voice_silence_hint'), choiceOf('voiceminutes', VOICE_MINUTES.map(minutes => [minutes, minutes + ' min']), cfg.rick.voice.minutes));
const hearingChoices = () => `<div class="card">${voicePace()}${cfg.rick.voice.speaks ? voiceInterrupts() : ''}${voiceMinutes()}</div>`;
RICK_PARTS.rickhear = {
  isMissing: () => !!voiceBroken,
  // Typing does all the same, so what is not downloaded is only offered.
  isOffered: () => !voiceBroken && rickVoice?.is_here === false,
  opens: () => readRickVoice(),
  draw: () => partTitle(tr('rick.part_hear'), tr('rick.voice_hint')) + (rickVoice ? (rickVoice.is_here ? hearingChoices() : '') + `<div class="card">${rickVoice.is_here ? lastTimes() : ''}${hearingRow()}</div>` : '')
};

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
  async voiceremove() { S.confirming = ''; if (rickEars) closeEars(); await invoke('rick_voice_remove'); voiceTook = null; voiceBroken = ''; readRickVoice() },
  voiceminutes(minutes) { saveRickVoice({ minutes: +minutes }) },
  voicepace(pace) { saveRickVoice({ pace }) },
  voiceinterrupts(interrupts) { saveRickVoice({ interrupts }) }
});
