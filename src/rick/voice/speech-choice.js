/* The part of the settings about speaking: the voice of Rick is heard, downloaded and chosen. The voices come from Rust (voice/speech), from the
   best to the simplest: another one there only needs its texts, `speech.<id>_...`, and its samples. */

const SPEECH_SPEEDS = { slow: 0.88, usual: 1, quick: 1.15 };
const SUGGESTED_SPEECH = 'pocket';
/* what may be done with each model, in the words of who made it */
const SPEECH_RULES = { pocket: 'https://huggingface.co/kyutai/pocket-tts', supertonic: 'https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE' };
cfg.rick.voice = { maker: 'windows', voice: '', speed: 'usual', ...cfg.rick.voice };

/* [{ id, megabytes, is_here, voices: [{ id, name, kind }] }], or null before they are read */
let speeches = null;
/* { id, percent } of the one being downloaded, and { id, why } of the one that failed */
let speechFetching = null, speechFailed = null;
/* { maker, voice } picked before its download was confirmed */
let speechWanted = null;
/* the one whose voices are on the page; empty for the one in use */
let speechLookedAt = '';
HEARD_FROM_EARS.fetching = (next => told => { if (speechFetching?.id === told.what) speechFetching.percent = told.percent; else if (told.what === 'hearing') next(told) })(HEARD_FROM_EARS.fetching);

async function readSpeeches() { speeches = await invoke('rick_speech', { language: locale() }) ?? null; draw() }
const speechChosen = () => ({ maker: cfg.rick.voice.maker, voice: cfg.rick.voice.voice });
const speechSpeed = () => SPEECH_SPEEDS[cfg.rick.voice.speed] ?? 1;
const speechOf = id => speeches?.find(speech => speech.id === id);
/* one that does not speak the language of the island is not offered */
const speechesOffered = () => speeches.filter(({ voices }) => voices.length);
/* what really speaks: Windows, when the chosen one is not here */
const speechInUse = () => { const { maker } = speechChosen(), chosen = speechOf(maker); return chosen?.is_here && chosen.voices.length ? chosen : speechOf('windows') };
const voiceInUse = speech => speech?.voices.find(({ id }) => id === cfg.rick.voice.voice) ?? speech?.voices[0];
const isVoiceInUse = (speech, voice) => speech === speechInUse() && voice === voiceInUse(speech);
/* the voice heard now, in words */
const speechSummary = () => { const speech = speechInUse(), voice = voiceInUse(speech); return voice ? `${tr(`speech.${speech.id}_name`)}, ${esc(voice.name)}` : '' };

const speakingSummary = () => !cfg.rick.voice.speaks ? tr('rick.only_written') : rickVoice?.can_speak === false ? tr('rick.voice_missing') : speechSummary();

const tryVoice = (maker, voice) => invoke('rick_speech_try', { text: tr('speech.sample'), language: locale(), chosen: { maker, voice }, speed: speechSpeed() });

const speechTerms = ({ id, megabytes }) => ({ helper: 'speech-' + id, text: `${tr('speech.terms', { n: megabytes })} <button class="text-link" data-do="speechrules:${id}">${tr('speech.rules')}</button>`, act: 'speechget:' + id, name: tr('rick.voice_download') });
const quietRow = (text, control) => `<div class="row"><span class="g wrap"><small class="wrap">${text}</small></span>${control}</div>`;
/* the one step that a maker of voices has now: adding, downloading, stopping or deleting */
function speechStep(speech) {
  const { id, is_here, megabytes } = speech;
  if (speechFetching?.id === id) return quietRow(`${tr('rick.voice_getting', { percent: speechFetching.percent })}<span class="bar"><i style="width:${speechFetching.percent}%"></i></span>`, fixButton(fix('voicestop', tr('check.cancel'))));
  if (!megabytes) return quietRow(tr('speech.more_in_windows'), fixButton(fix('voiceadd', tr('rick.voice_add'))));
  if (isDeleting('speech-' + id)) return deleteRow('speechremove:' + id, tr('rick.delete_ask', { n: megabytes }));
  const failed = speechFailed?.id !== id ? '' : tr(speechFailed.why === 'broken' ? 'speech.broken' : 'rick.voice_get_failed');
  if (is_here) return quietRow(failed || tr('speech.is_here'), deleteButton('speech-' + id, tr('speech.remove', { n: megabytes })));
  // One download at a time: they are stopped together.
  const isBusy = speechFetching || voicePercent != null;
  return confirmsFor(speechTerms(speech)) || quietRow(failed || tr('speech.try_first'), isBusy ? '' : fixButton(fix('confirm:install-speech-' + id, tr('speech.download', { n: megabytes })), 'a'));
}
const voiceKind = kind => kind ? tr('speech.kind_' + kind) : '';
const voiceOption = (speech, voice) => `<div class="voice-option">${bt(`speechhear:${speech.id},${esc(voice.id)}`, isSampleHeard(speech.id, voice.id) ? 'pause' : 'play', tr('speech.hear', { voice: esc(voice.name) }), 'sm')}<button class="g" data-do="speechuse:${speech.id},${esc(voice.id)}" aria-pressed="${isVoiceInUse(speech, voice)}"><b>${esc(voice.name)}</b><small>${voiceKind(voice.kind)}</small>${isVoiceInUse(speech, voice) ? I('ok') : ''}</button></div>`;
const speechCard = speech => `<div class="card speech"><ul class="for-and-against"><li class="pro">${tr(`speech.${speech.id}_good`)}</li><li class="con">${tr(`speech.${speech.id}_bad`)}</li></ul>${speechStep(speech)}
  <div class="voice-options">${speech.voices.map(voice => voiceOption(speech, voice)).join('')}</div></div>`;

/* the makers side by side, to compare at a glance */
const speechInSight = () => { const offered = speechesOffered(); return offered.find(({ id }) => id === speechLookedAt) ?? offered.find(speech => speech === speechInUse()) ?? offered[0] };
function speechState(speech) {
  const { id, is_here, megabytes } = speech;
  if (speechFetching?.id === id) return tr('rick.voice_getting', { percent: speechFetching.percent });
  if (is_here) return tr(speech === speechInUse() ? 'speech.in_use' : 'speech.ready');
  return id === SUGGESTED_SPEECH ? `<span class="suggested">${tr('speech.suggested', { n: megabytes })}</span>` : megabytes + ' MB';
}
const speechTile = speech => `<button data-do="speechlook:${speech.id}" aria-pressed="${speech === speechInSight()}"><b>${tr(`speech.${speech.id}_name`)}</b><small>${tr(`speech.${speech.id}_quality`)}</small><small>${speechState(speech)}</small></button>`;
const speechTiles = () => speechInSight() ? `<div class="speech-tiles">${speechesOffered().map(speechTile).join('')}</div>${speechCard(speechInSight())}` : '';

const speaksRow = () => rowSaying(tr('rick.voice_speaks'), cfg.rick.voice.speaks ? '' : tr('rick.voice_silent_hint'), switchFor('voicespeaks', cfg.rick.voice.speaks, tr('rick.voice_speaks')));
const noVoiceRow = () => rickVoice?.can_speak === false ? rowSaying(tr('rick.voice_no_voice', { language: tr('language.name') }), '', fixButton(fix('voiceadd', tr('rick.voice_add'))), `<span class="warned">${I('alert')}</span>`) : '';
const speechSpeedRow = () => rowSaying(tr('speech.speed'), '', choiceOf('speechspeed', Object.keys(SPEECH_SPEEDS).map(speed => [speed, tr('speech.speed_' + speed)]), cfg.rick.voice.speed));
RICK_PARTS.rickspeak = {
  isMissing: () => cfg.rick.voice.speaks && rickVoice?.can_speak === false,
  opens() { stopSample(); speechLookedAt = ''; speechWanted = null; readRickVoice(); readSpeeches() },
  draw: () => partTitle(tr('rick.part_speak'), tr('speech.hint')) + (cfg.rick.voice.speaks ? `<div class="card">${speaksRow()}${noVoiceRow()}${speechSpeedRow()}</div>${speeches ? speechTiles() : ''}` : `<div class="card">${speaksRow()}</div>`)
};

const twoOf = given => { const at = given.indexOf(','); return [given.slice(0, at), given.slice(at + 1)] };
Object.assign(A, {
  voicespeaks() { saveRickVoice({ speaks: !cfg.rick.voice.speaks }) },
  voiceadd() { invoke('open_voices') },
  speechlook(maker) { speechLookedAt = maker; speechWanted = null; S.confirming = '' },
  speechhear(given) { const [maker, voice] = twoOf(given); return hearSample(maker, voice, speechOf(maker).megabytes ? null : () => tryVoice(maker, voice)) },
  /* one that is not here yet is chosen by downloading it */
  speechuse(given) {
    const [maker, voice] = twoOf(given);
    if (speechOf(maker).is_here) { saveRickVoice({ maker, voice }); return readRickVoice() }
    if (speechFetching || voicePercent != null) return;
    speechLookedAt = maker; speechWanted = { maker, voice }; S.confirming = 'install-speech-' + maker;
  },
  async speechget(maker) {
    S.confirming = ''; speechFailed = null; speechLookedAt = maker;
    const voice = speechWanted?.maker === maker ? speechWanted.voice : speechOf(maker).voices[0].id;
    speechFetching = { id: maker, percent: 0 }; draw();
    const why = await invoke('rick_speech_get', { id: maker });
    speechFetching = null;
    if (why && why !== 'stopped') speechFailed = { id: maker, why: 'download' };
    await readSpeeches();
    if (why) return;
    // Heard at once, which is also how it is known to work on this computer.
    if (await tryVoice(maker, voice)) { saveRickVoice({ maker, voice }); readRickVoice() } else { speechFailed = { id: maker, why: 'broken' }; draw() }
  },
  async speechremove(maker) {
    S.confirming = ''; speechLookedAt = maker;
    if (rickEars) closeEars();
    stopSample();
    await invoke('rick_speech_remove', { id: maker });
    if (cfg.rick.voice.maker === maker) saveRickVoice({ maker: 'windows', voice: '' });
    await readSpeeches(); readRickVoice();
  },
  speechspeed(speed) { saveRickVoice({ speed }) },
  speechrules(id) { invoke('open_link', { address: SPEECH_RULES[id] }) }
});
