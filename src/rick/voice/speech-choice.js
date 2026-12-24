/* The page where the voice of Rick is heard, downloaded and chosen. The voices come from Rust (voice/speech), from the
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
const speechSummary = () => { const speech = speechInUse(), voice = voiceInUse(speech); return voice ? `${tr(`speech.${speech.id}_name`)}, ${esc(voice.name)}` : '' };

const tryVoice = (maker, voice) => invoke('rick_speech_try', { text: tr('speech.sample'), language: locale(), chosen: { maker, voice }, speed: speechSpeed() });

const speechTerms = ({ id, megabytes }) => ({ helper: 'speech-' + id, text: tr('speech.terms', { n: megabytes }), act: 'speechget:' + id, name: tr('rick.voice_download') });
function speechButton(speech) {
  const { id, is_here, megabytes } = speech;
  if (speechFetching?.id === id) return fixButton(fix('voicestop', tr('check.cancel')));
  if (!megabytes) return '';
  if (is_here) return bt('speechremove:' + id, 'trash', tr('speech.remove', { n: megabytes }), 'sm');
  return speechFetching ? '' : asksFor('speech-' + id, tr('rick.voice_download'));
}
function speechState({ id, megabytes, is_here }) {
  if (speechFetching?.id === id) return `${tr('rick.voice_getting', { percent: speechFetching.percent })}<span class="bar"><i style="width:${speechFetching.percent}%"></i></span>`;
  if (speechFailed?.id === id) return tr(speechFailed.why === 'broken' ? 'speech.broken' : 'rick.voice_get_failed');
  return tr(!megabytes ? 'speech.comes_with' : is_here ? 'speech.is_here' : 'speech.size', { n: megabytes });
}
const voiceKind = kind => kind ? tr('speech.kind_' + kind) : '';
const voiceOption = (speech, voice) => `<div class="voice-option">${bt(`speechhear:${speech.id},${voice.id}`, isSampleHeard(speech.id, voice.id) ? 'pause' : 'play', tr('speech.hear', { voice: esc(voice.name) }), 'sm')}<button class="g" data-do="speechuse:${speech.id},${esc(voice.id)}" aria-pressed="${isVoiceInUse(speech, voice)}"><b>${esc(voice.name)}</b><small>${voiceKind(voice.kind)}</small>${isVoiceInUse(speech, voice) ? I('ok') : ''}</button></div>`;
const speechCard = speech => `<div class="card speech"><div class="row"><span class="g"><b>${tr(`speech.${speech.id}_name`)}</b> <span class="quality">${tr(`speech.${speech.id}_quality`)}</span>${speech.id === SUGGESTED_SPEECH ? `<span class="suggested">${tr('speech.suggested')}</span>` : ''}<small class="wrap">${speechState(speech)}</small></span>${speechButton(speech)}</div>
  ${confirmsFor(speechTerms(speech))}${S.confirming === 'install-speech-' + speech.id ? `<div class="row">${fixButton(fix('speechrules:' + speech.id, tr('speech.rules')))}</div>` : ''}
  <ul class="for-and-against"><li class="pro">${tr(`speech.${speech.id}_good`)}</li><li class="con">${tr(`speech.${speech.id}_bad`)}</li></ul>
  <div class="voice-options">${speech.voices.map(voice => voiceOption(speech, voice)).join('')}</div></div>`;
const speechSpeedLine = () => `<div class="card">${line(tr('speech.speed'), `<div class="seg">${Object.keys(SPEECH_SPEEDS).map(speed => `<button data-do="speechspeed:${speed}" aria-pressed="${cfg.rick.voice.speed === speed}">${tr('speech.speed_' + speed)}</button>`).join('')}</div>`)}</div>`;
SUB.rickspeech = () => back(tr('speech.title'), 'rickvoice') + `<div class="hint">${tr('speech.hint')}</div>` + (speeches ? speechesOffered().map(speechCard).join('') + speechSpeedLine() : '');

const twoOf = given => { const at = given.indexOf(','); return [given.slice(0, at), given.slice(at + 1)] };
Object.assign(A, {
  speechhear(given) { const [maker, voice] = twoOf(given); return hearSample(maker, voice, speechOf(maker).megabytes ? null : () => tryVoice(maker, voice)) },
  /* one that is not here yet is chosen by downloading it */
  speechuse(given) {
    const [maker, voice] = twoOf(given);
    if (speechOf(maker).is_here) { saveRickVoice({ maker, voice }); return readRickVoice() }
    if (speechFetching) return;
    speechWanted = { maker, voice }; S.confirming = 'install-speech-' + maker;
  },
  async speechget(maker) {
    S.confirming = ''; speechFailed = null;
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
    if (rickEars) closeEars();
    stopSample();
    await invoke('rick_speech_remove', { id: maker });
    if (cfg.rick.voice.maker === maker) saveRickVoice({ maker: 'windows', voice: '' });
    await readSpeeches(); readRickVoice();
  },
  speechspeed(speed) { saveRickVoice({ speed }) },
  speechrules(id) { invoke('open_link', { address: SPEECH_RULES[id] }) }
});
const opensVoicePage = A.sub;
A.sub = page => { opensVoicePage(page); if (page === 'rickspeech' || page === 'rickvoice') { stopSample(); readSpeeches() } };
