/* From what the small model of this computer felt (src-tauri/src/rick/hunch) to something the island does or tells, or to
   nothing, and then the request goes on to the AI. Being wrong is worse than waiting two seconds, so whatever has a
   doubt, a second request in it or a value that was not found is left for the AI. */

/* two requests in one, and a reminder of nothing in particular */
const SECOND_REQUEST = / (?:e|and|depois|then) (?:me |a |o |the )?(?:abre|abr|abaix|aument|coloc|bot|poe|paus|pul|tranc|bloque|tir|lembr|avis|cri|anot|deslig|lig|toc|sob|open|turn|lock|skip|play|pause|set|remind|take|mute|lower|raise|next|louder|make)/;
/* "it is too low" asks for more and says "low": only a verb tells which way to go */
const COMPLAINS = /\b(?:demais|muito|baixinh\w*|que som|too|so|really)\b/, SAYS_WHICH_WAY = /\b(?:aument\w*|abaix\w*|baixa|diminu\w*|reduz\w*|sob[ea]\w*|levanta\w*|clareia|escurec\w*|mais|menos|raise|lower|turn|increase|decrease|dim|brighter|louder|quieter|more|less)\b/;
const HAS_DIRECTION = ['volume.up', 'volume.down', 'brightness.up', 'brightness.down'];
const plainSentence = text => plainWord(text).replace(/[^\p{L}\p{N}:%]+/gu, ' ').trim();
/* "put Recife in the weather", "open the PR 133": something to do, where the island only knows how to tell */
const ONLY_TELLS = ['weather.look', 'agents.look', 'github.look', 'system.look'], ASKS_TO_CHANGE = /\b(?:adicion\w*|bota|coloca|poe|tira|remov\w*|abr[ei]\w*|marca|roda|refaz|repete|add|put|make|set|remove|follow|troca|muda|ejeta|encerra|fecha|eject|switch|change|close|open|mark|run|rerun|dismiss)\b/;
function isDoubtful(intent, words) {
  if (ONLY_TELLS.includes(intent) && ASKS_TO_CHANGE.test(words)) return true;
  if (SECOND_REQUEST.test(` ${words} `)) return true;
  return HAS_DIRECTION.includes(intent) && COMPLAINS.test(words) && !SAYS_WHICH_WAY.test(words.replace(/\bmuito (?:alto|baixo)\b/g, ''));
}

const HUNCH_STEP = 10;
const oneNumber = (words, most) => { const found = words.match(/\d+/g) ?? []; return found.length === 1 && +found[0] <= most ? +found[0] : null };
const percentIn = words => /\b(?:metade|half)\b/.test(words) ? 50 : oneNumber(words, 100);
const asOrder = (name, input = {}) => ({ name, input });
const towards = (now, step) => Math.max(0, Math.min(100, now + step));
const percentOrder = (name, percent) => percent == null ? null : asOrder(name, { percent });
const brightnessNow = () => screens.length ? Math.round(screens.reduce((sum, { percent }) => sum + percent, 0) / screens.length) : null;
/* only the length: a name guessed from a loose sentence would be read back wrong */
function timerOrder(words) {
  const found = parseTimer(words);
  return found ? asOrder('timer.create', { seconds: found.seconds, name: '' }) : null;
}
/* the one whose name was said, or the only one: a name that is of none is for the AI */
function timerIn(words) {
  const named = timers.filter(({ name }) => name && ` ${words} `.includes(` ${plainSentence(name)} `));
  return named.length === 1 ? named[0] : timers.length === 1 ? timers[0] : null;
}
const timerOrderFor = (name, input = {}) => words => { const timer = timerIn(words); return timer && asOrder(name, { timer: String(timer.id), ...input }) };
/* "put 5 more minutes": taking time away is not something he does */
function moreTimeOrder(words) {
  const more = /\b(?:tira|menos|diminui|less|remove)\b/.test(words) ? null : parseTimer(words);
  return more && timerOrderFor('timer.change', { change: 'add', seconds: more.seconds })(words);
}
function focusOrder(words) {
  const [work = 25, rest = 5, ...others] = (words.match(/\d+/g) ?? []).map(Number);
  return !others.length && work >= 1 && work <= 180 && rest >= 1 && rest <= 180 ? asOrder('pomodoro.start', { work, rest }) : null;
}
/* the tab by its name in any language of the island */
function tabOrder(words) {
  const isNamed = ([tab]) => Object.values(LANGUAGES).some(texts => ` ${words} `.includes(` ${plainWord(texts['tab.' + tab] ?? ' ')} `));
  const named = orderedTabs().filter(isNamed);
  return named.length === 1 ? asOrder('tab.open', { tab: named[0][0] }) : null;
}

/* What the island does by itself: only what is easy to take back. A reminder and a note keep the words of the user, and
   finding which ones they are is better done by the AI, unless command-words.js already understood them. */
const HUNCH_ORDERS = {
  'timer.create': timerOrder, 'timer.cancel': timerOrderFor('timer.change', { change: 'cancel' }), 'timer.pause': timerOrderFor('timer.change', { change: 'pause' }), 'timer.resume': timerOrderFor('timer.change', { change: 'resume' }), 'timer.more': moreTimeOrder, 'pomodoro.start': focusOrder, 'stopwatch.start': () => asOrder('stopwatch.start'), 'tab.open': tabOrder,
  'volume.set': words => percentOrder('volume.set', percentIn(words)), 'volume.up': () => percentOrder('volume.set', towards(sys?.volume ?? 0, HUNCH_STEP)), 'volume.down': () => percentOrder('volume.set', towards(sys?.volume ?? 0, -HUNCH_STEP)),
  'brightness.set': words => percentOrder('brightness.set', percentIn(words)), 'brightness.up': () => brightnessNow() == null ? null : percentOrder('brightness.set', towards(brightnessNow(), HUNCH_STEP)), 'brightness.down': () => brightnessNow() == null ? null : percentOrder('brightness.set', towards(brightnessNow(), -HUNCH_STEP)),
  'sound.mute': () => asOrder('sound.mute', { on: true }), 'sound.unmute': () => asOrder('sound.mute', { on: false }),
  'music.pause': () => asOrder('music.play', { on: false }), 'music.play': () => asOrder('music.play', { on: true }), 'music.next': () => asOrder('music.next'), 'music.previous': () => asOrder('music.previous'),
  'microphone.off': () => asOrder('microphone.switch', { on: false }), 'microphone.on': () => asOrder('microphone.switch', { on: true }), 'awake.on': () => asOrder('awake.switch', { on: true }), 'awake.off': () => asOrder('awake.switch', { on: false }),
  'theme.set': words => themeOrder(words), 'screen.lock': () => asOrder('screen.lock'), 'photo.take': () => asOrder('photo.take')
};
/* a theme by its name in any language of the island */
function themeOrder(words) {
  const name = /\b(?:escur\w*|dark|preto|black)\b/.test(words) ? 'dark' : /\b(?:clar\w*|light|branc\w*|white)\b/.test(words) ? 'light' : Object.keys(THEMES).find(theme => Object.values(LANGUAGES).some(texts => ` ${words} `.includes(` ${plainWord(texts['theme.' + theme] ?? ' ')} `)));
  return name ? asOrder('theme.set', { theme: name }) : null;
}
