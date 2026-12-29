/* The part of the settings about speaking: the voice of Rick is heard, downloaded and chosen. The voices come from Rust (voice/speech), from the
   best to the simplest: another one there only needs its texts, `speech.<id>_...`, and its samples. */

const SPEECH_SPEEDS = { slow: 0.88, usual: 1, quick: 1.15 };
const SUGGESTED_SPEECH = 'pocket';
/* what may be done with each model, in the words of who made it */
const SPEECH_RULES = { pocket: 'https://huggingface.co/kyutai/pocket-tts', supertonic: 'https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE' };
cfg.rick.voice = { maker: 'windows', voice: '', speed: 'usual', ...cfg.rick.voice };

/* [{ id, megabytes, is_here, packs: [{ language, megabytes, is_here }], voices: [{ id, name, kind }] }], or null before
   they are read. What needs no pack speaks all of its languages with one download. */
let speeches = null;
/* { id, percent } of the one being downloaded, and { id, why } of the one that failed */
let speechFetching = null, speechFailed = null;
/* { maker, voice } picked before its download was confirmed */
let speechWanted = null;
/* the one whose voices are on the page; empty for the one in use */
let speechLookedAt = '';
/* what is heard, and downloaded when nothing is here: a language, all of them, or, when empty, the one of the island */
const ALL_LANGUAGES = 'all';
let speechLanguage = '';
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

const speakingSummary = () => !cfg.rick.voice.speaks ? tr('rick.only_written') : lacksVoice() ? tr('rick.voice_missing') : speechSummary();

const tryVoice = (maker, voice, language, text = LANGUAGES[language]['speech.sample']) => invoke('rick_speech_try', { text, language: localeOf(language), chosen: { maker, voice }, speed: speechSpeed(), names: namesToSay(localeOf(language)) });

/* ---------- its languages ---------- */
const languageName = code => LANGUAGES[code]['language.name'];
const languageHeard = () => LANGUAGES[speechLanguage] ? speechLanguage : languageInUse();
const mayChoosePacks = ({ packs, is_here }) => packs.length > 1 && !is_here;
const packsWanted = ({ packs }) => speechLanguage === ALL_LANGUAGES ? packs : packs.filter(({ language }) => language === languageHeard());
/* what every language needs comes with the first one */
const megabytesOf = ({ is_here, megabytes }, packs) => packs.reduce((all, pack) => all + pack.megabytes, is_here ? 0 : megabytes);
const codesOf = packs => packs.map(({ language }) => language).join('+');
const languageOptions = () => Object.keys(LANGUAGES).map(code => [code, languageName(code)]);
const packsRow = ({ packs }) => rowSaying(tr('speech.languages'), '', choiceOf('speechlanguage', [...packs.map(({ language }) => [language, languageName(language)]), [ALL_LANGUAGES, tr('speech.both')]], speechLanguage || languageInUse()));
const hearsRow = () => rowSaying(tr('speech.hear_in'), '', choiceOf('speechlanguage', languageOptions(), languageHeard()));

const speechTerms = ({ id }, megabytes, packs, helper) => ({ helper, text: `${tr('speech.terms', { n: megabytes })} <button class="text-link" data-do="speechrules:${id}">${tr('speech.rules')}</button>`, act: `speechget:${id},${codesOf(packs)}`, name: tr('rick.voice_download') });
const quietRow = (text, control) => `<div class="row"><span class="g wrap"><small class="wrap">${text}</small></span>${control}</div>`;
/* One download at a time: they are stopped together. */
const isDownloading = () => !!speechFetching || !!hunchFetching || voicePercent != null;
const downloadOrWait = button => isDownloading() ? `<small>${tr('rick.one_download')}</small>` : button;
function speechDownloadRow(speech, packs, helper, text) {
  const megabytes = megabytesOf(speech, packs);
  return !isDownloading() && confirmsFor(speechTerms(speech, megabytes, packs, helper)) || text(downloadOrWait(fixButton(fix('confirm:install-' + helper, tr('speech.download', { n: megabytes })), 'a')));
}
/* each language that is here, or could be, once there is one */
function packRow(speech, pack) {
  const what = `speech-${speech.id}-${pack.language}`, name = languageName(pack.language);
  if (isDeleting(what)) return deleteRow(`speechremove:${speech.id},${pack.language}`, tr('rick.delete_ask', { n: pack.megabytes }), name);
  if (pack.is_here) return rowSaying(name, tr('speech.is_here'), deleteButton(what, tr('speech.remove', { n: pack.megabytes })));
  return speechDownloadRow(speech, [pack], what, control => rowSaying(name, tr('speech.pack_missing'), control));
}
/* the step that a maker of voices has now: adding, downloading, stopping or deleting */
function speechStep(speech) {
  const { id, is_here, megabytes, packs } = speech;
  if (speechFetching?.id === id) return quietRow(`${tr('rick.voice_getting', { percent: speechFetching.percent })}<span class="bar"><i style="width:${speechFetching.percent}%"></i></span>`, fixButton(fix('voicestop', tr('check.cancel'))));
  if (!megabytes) return quietRow(tr('speech.more_in_windows'), fixButton(fix('voiceadd', tr('rick.voice_add'))));
  if (isDeleting('speech-' + id)) return deleteRow('speechremove:' + id, tr('rick.delete_ask', { n: megabytes }));
  const failed = speechFailed?.id !== id ? '' : tr(speechFailed.why === 'broken' ? 'speech.broken' : 'rick.voice_get_failed');
  if (is_here && packs.length) return (failed ? quietRow(failed, '') : '') + packs.map(pack => packRow(speech, pack)).join('');
  if (is_here) return quietRow(failed || tr('speech.is_here'), deleteButton('speech-' + id, tr('speech.remove', { n: megabytes })));
  return speechDownloadRow(speech, packsWanted(speech), 'speech-' + id, control => quietRow(failed || tr('speech.try_first'), control));
}
const voiceKind = kind => kind ? tr('speech.kind_' + kind) : '';
const voiceOption = (speech, voice) => `<div class="voice-option">${bt(`speechhear:${speech.id},${esc(voice.id)}`, isSampleHeard(speech.id, voice.id) ? 'pause' : 'play', tr('speech.hear', { voice: esc(voice.name) }), 'sm')}<button class="g" data-do="speechuse:${speech.id},${esc(voice.id)}" aria-pressed="${isVoiceInUse(speech, voice)}"><b>${esc(voice.name)}</b><small>${voiceKind(voice.kind)}</small>${isVoiceInUse(speech, voice) ? I('ok') : ''}</button></div>`;
const speechCard = speech => `<div class="card speech"><ul class="for-and-against"><li class="pro">${tr(`speech.${speech.id}_good`)}</li><li class="con">${tr(`speech.${speech.id}_bad`)}</li></ul>${mayChoosePacks(speech) ? packsRow(speech) : ''}${speechStep(speech)}${speech.megabytes && !mayChoosePacks(speech) ? hearsRow() : ''}
  <div class="voice-options">${speech.voices.map(voice => voiceOption(speech, voice)).join('')}</div></div>`;

/* the makers side by side, to compare at a glance */
const speechInSight = () => { const offered = speechesOffered(); return offered.find(({ id }) => id === speechLookedAt) ?? offered.find(speech => speech === speechInUse()) ?? offered[0] };
function speechState(speech) {
  const { id, is_here } = speech, megabytes = megabytesOf(speech, packsWanted(speech));
  if (speechFetching?.id === id) return tr('rick.voice_getting', { percent: speechFetching.percent });
  if (is_here) return tr(speech === speechInUse() ? 'speech.in_use' : 'speech.ready');
  return id === SUGGESTED_SPEECH ? `<span class="suggested">${tr('speech.suggested', { n: megabytes })}</span>` : megabytes + ' MB';
}
const speechTile = speech => `<button data-do="speechlook:${speech.id}" aria-pressed="${speech === speechInSight()}"><b>${tr(`speech.${speech.id}_name`)}</b><small>${tr(`speech.${speech.id}_quality`)}</small><small>${speechState(speech)}</small></button>`;
const speechTiles = () => speechInSight() ? `<div class="speech-tiles">${speechesOffered().map(speechTile).join('')}</div>${speechCard(speechInSight())}` : '';

const speaksRow = () => rowSaying(tr('rick.voice_speaks'), tr(cfg.rick.voice.speaks ? 'speech.follows' : 'rick.voice_silent_hint'), switchFor('voicespeaks', cfg.rick.voice.speaks, tr('rick.voice_speaks')));
const noVoiceRow = () => lacksVoice() ? rowSaying(tr('rick.voice_no_voice', { language: tr('language.name') }), '', fixButton(fix('voiceadd', tr('rick.voice_add'))), `<span class="warned">${I('alert')}</span>`) : '';
const speechSpeedRow = () => rowSaying(tr('speech.speed'), '', choiceOf('speechspeed', Object.keys(SPEECH_SPEEDS).map(speed => [speed, tr('speech.speed_' + speed)]), cfg.rick.voice.speed));
RICK_PARTS.rickspeak = {
  isMissing: () => cfg.rick.voice.speaks && lacksVoice(),
  opens() { stopSample(); speechLookedAt = speechLanguage = ''; speechWanted = null; readRickVoice(); readSpeeches() },
  draw: () => partTitle(tr('rick.part_speak'), tr('speech.hint')) + (cfg.rick.voice.speaks ? `<div class="card">${speaksRow()}${noVoiceRow()}${speechSpeedRow()}</div>${speeches ? speechTiles() : ''}` : `<div class="card">${speaksRow()}</div>`)
};

const twoOf = given => { const at = given.indexOf(','); return [given.slice(0, at), given.slice(at + 1)] };
Object.assign(A, {
  voicespeaks() { saveRickVoice({ speaks: !cfg.rick.voice.speaks }) },
  voiceadd() { invoke('open_voices') },
  speechlook(maker) { speechLookedAt = maker; speechWanted = null; S.confirming = '' },
  speechlanguage(code) { stopSample(); speechLanguage = code; S.confirming = '' },
  speechhear(given) { const [maker, voice] = twoOf(given); return hearSample(maker, voice, languageHeard(), speechOf(maker).megabytes ? null : () => tryVoice(maker, voice, languageInUse())) },
  /* one that is not here yet is chosen by downloading it */
  speechuse(given) {
    const [maker, voice] = twoOf(given);
    if (speechOf(maker).is_here) { saveRickVoice({ maker, voice }); return readRickVoice() }
    if (isDownloading()) return;
    speechLookedAt = maker; speechWanted = { maker, voice }; S.confirming = 'install-speech-' + maker;
  },
  /* "pocket,pt+en"; no language when one download has them all */
  async speechget(given) {
    const [maker, codes] = twoOf(given), languages = codes.split('+').filter(Boolean);
    S.confirming = ''; speechFailed = null; speechLookedAt = maker;
    const voice = speechWanted?.maker === maker ? speechWanted.voice : cfg.rick.voice.maker === maker ? voiceInUse(speechOf(maker)).id : speechOf(maker).voices[0].id;
    speechFetching = { id: maker, percent: 0 }; draw();
    const why = await invoke('rick_speech_get', { id: maker, languages });
    speechFetching = null;
    if (why && why !== 'stopped') speechFailed = { id: maker, why: 'download' };
    await readSpeeches();
    if (why) return;
    // Heard at once, which is also how it is known to work on this computer.
    if (await tryVoice(maker, voice, languages.length && !languages.includes(languageInUse()) ? languages[0] : languageInUse())) { saveRickVoice({ maker, voice }); readRickVoice() } else { speechFailed = { id: maker, why: 'broken' }; draw() }
  },
  /* without a language, everything of this maker */
  async speechremove(given) {
    const [maker, language] = given.split(',');
    S.confirming = ''; speechLookedAt = maker;
    if (rickEars) closeEars();
    stopSample();
    await invoke('rick_speech_remove', { id: maker, language: language ?? null });
    await readSpeeches();
    if (cfg.rick.voice.maker === maker && !speechOf(maker).is_here) saveRickVoice({ maker: 'windows', voice: '' });
    readRickVoice();
  },
  speechspeed(speed) { saveRickVoice({ speed }) },
  speechrules(id) { invoke('open_link', { address: SPEECH_RULES[id] }) }
});
