/* Talking over Rick. He goes quiet at the first words, and what they were decides the rest: a noise or an "aham" lets
   him go on from where he was, and anything else is heard as a request. */

const INTERRUPTS = ['never', 'headphones', 'always'];
/* says that someone is listening, not that he should stop */
const NODS = new Set(['aham', 'uhum', 'ahan', 'hum', 'hm', 'ah', 'ta', 'ta bom', 'certo', 'entendi', 'legal', 'sei', 'beleza', 'uh huh', 'mm', 'right', 'i see', 'got it']);
const HUSHES = new Set(['chega', 'quieto', 'silencio', 'shh', 'ja entendi', 'ja chega', 'para de falar', 'pode parar', 'enough', 'quiet', 'silence', 'stop talking', 'thats enough']);
/* this much of what was heard being his own words, it came from the speakers */
const OWN_WORDS = 0.8, SURE_OF_OWN_WORDS = 3;

/* what he is saying, while he may be interrupted */
let saidOverSpeakers = '', isRickPaused = false, hearsHimself = false;
const interruptsNow = () => hearsHimself ? 'never' : cfg.rick.voice.interrupts;

const spokenWords = text => plainWord(text).replace(/'/g, '').split(/[^a-z0-9]+/).filter(Boolean);
function areHisWords(words) {
  const his = new Set(spokenWords(saidOverSpeakers));
  return words.length > 0 && words.filter(word => his.has(word)).length / words.length >= OWN_WORDS;
}

function pauseRick() {
  if (!saidOverSpeakers || isRickPaused) return;
  isRickPaused = true;
  invoke('rick_pause', { paused: true });
}
function letRickGoOn() {
  if (!isRickPaused) return;
  isRickPaused = false;
  invoke('rick_pause', { paused: false });
  if (rickEars) rickEars.stage = 'speaking';
}
function cutRick() { isRickPaused = false; saidOverSpeakers = ''; readingOf = null; invoke('rick_quiet') }

/* Whether what was heard is for him to do. Said while he was quiet, it always is. */
function takesTheFloor(heard) {
  if (!isRickPaused) return true;
  const text = cleanSpeech(heard), words = spokenWords(text), said = words.join(' ');
  // With a request going on, "cancela" is also about the request.
  if (HUSHES.has(said) || spokenAnswer(text) === 'no') { cutRick(); return rickBusy() }
  if (onlyCalled(heard)) { cutRick(); return true }
  const isEcho = areHisWords(words);
  if (isEcho && words.length >= SURE_OF_OWN_WORDS) { hearsHimself = true; rickEars.hint = tr('rick.voice_echo') }
  if (!text || isEcho || NODS.has(said) || spokenAnswer(text) === 'yes') { letRickGoOn(); return false }
  cutRick();
  return true;
}
