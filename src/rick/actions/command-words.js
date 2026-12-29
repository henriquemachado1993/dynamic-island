/* Reads a short order without any AI: "timer 10 min tea", "amanhã 10h lembrar pagar a luz", "brilho 40". The word that
   names the order may be anywhere, except for a note, and Portuguese and English are always understood. A sentence with
   anything left over that has no meaning here is not guessed at. */

const ORDER_WORDS = {
  timer: 'timer temporizador', pomodoro: 'pomodoro', stopwatch: 'cronometro stopwatch', reminder: 'lembrar lembra lembre lembrete lembre-me lembra-me remind reminder',
  volume: 'volume som sound', brightness: 'brilho brightness', mute: 'mudo mutar silenciar mute', unmute: 'desmutar unmute', pause: 'pausar pausa pause', play: 'tocar toca play', next: 'proxima proximo pular pula pule next skip', previous: 'anterior previous',
  microphone: 'microfone microphone mic', awake: 'acordado awake', lock: 'bloquear trancar lock', photo: 'capturar capture print screenshot'
};
const orderNamed = new Map(Object.entries(ORDER_WORDS).flatMap(([order, words]) => words.split(' ').map(word => [word, order])));
/* these keep the words of the user, so they win over an order named inside those words */
const KEEP_WORDS = ['timer', 'reminder'];
const EMPTY_WORDS = new Set('a o as os um uma de do da em no na para pra por cento percent the to at of my me meu minha please favor video musica music song faixa track som sound tela screen essa esta this computador computer pc'.split(' '));
const SHORTEST_FIXED = 5;
const wordsIn = text => [...text.matchAll(/[\p{L}\p{N}]+(?:-\p{L}+)*/gu)].map(found => ({ word: plainWord(found[0]), at: found.index, end: found.index + found[0].length }));
const without = (text, { at, end }) => text.slice(0, at) + ' ' + text.slice(end);

/* one letter missing, extra or changed, or two neighbors swapped */
function isNearly(typed, wanted) {
  if (Math.abs(typed.length - wanted.length) > 1) return false;
  let from = 0;
  while (from < wanted.length && typed[from] === wanted[from]) from++;
  const rest = [typed.slice(from), wanted.slice(from)];
  return rest[0].slice(1) === rest[1] || rest[0] === rest[1].slice(1) || rest[0].slice(1) === rest[1].slice(1) || (rest[0][0] === rest[1][1] && rest[0][1] === rest[1][0] && rest[0].slice(2) === rest[1].slice(2));
}
function nearestOrder(typed) {
  const near = [...orderNamed].filter(([word]) => word.length >= SHORTEST_FIXED && isNearly(typed, word));
  return new Set(near.map(([, order]) => order)).size === 1 ? { order: near[0][1], fixed: near[0][0] } : null;
}

/* ---------- what each order needs: { name, input }, { needs } while it is incomplete, or null when it is something else ---------- */
const leftovers = rest => wordsIn(rest).filter(({ word }) => !EMPTY_WORDS.has(word));
const orderAlone = (name, input = {}) => rest => leftovers(rest).length ? null : { name, input };
/* "cria um timer", "set a timer": the verb is not the name of it */
const MAKES_IT = /^(?:cri[ae]r?|coloc[ae]r?|coloque|bot[ae]r?|inici[ae]r?|comec[ae]r?|começ[ae]r?|faz|faca|faça|set|start|create|make)(?:\s+(?:um|uma|o|a|an|the))?(?:\s+|$)/i;
function readTimer(rest) {
  const found = parseTimer(rest);
  if (!found) return leftovers(rest).length ? null : { needs: 'timer' };
  const name = found.name.replace(MAKES_IT, '').replace(/^(?:(?:d[eoa]|para|pra|pro|for|of)(?:\s+(?:o|a|the))?(?:\s+|$))+/i, '').replace(/\s+(?:de|of|for)$/i, '');
  return { name: 'timer.create', input: { seconds: found.seconds, name } };
}
function readPomodoro(rest) {
  const numbers = leftovers(rest).map(({ word }) => +word);
  if (![0, 2].includes(numbers.length) || !numbers.every(minutes => minutes >= 1 && minutes <= 180)) return null;
  const [work, pause] = numbers.length ? numbers : [25, 5];
  return { name: 'pomodoro.start', input: { work, rest: pause } };
}
/* "tomorrow" is what most changes a reminder, so it is the only word of the user that is fixed */
const fixTomorrow = text => text.replace(/\p{L}+/gu, word => { const typed = plainWord(word); return typed !== 'manha' && !['amanha', 'tomorrow'].includes(typed) && ['amanha', 'tomorrow'].some(day => isNearly(typed, day)) ? tomorrowLike(typed) : word });
const tomorrowLike = typed => isNearly(typed, 'amanha') ? 'amanhã' : 'tomorrow';
/* "guarda um lembrete: sempre que for abrir algo, tenta de outra forma" is a way of doing things, with no hour to be told */
const EVERY_TIME_THAT = /\b(?:sempre que|toda vez que|todas as vezes que|whenever|every time)\b/;
function readReminderOrder(rest) {
  const text = fixTomorrow(rest).replace(/\s+/g, ' ').trim();
  if (EVERY_TIME_THAT.test(plainWord(text)) && !readReminder(text).at) return null;
  if (!leftovers(text).length) return { needs: 'reminder' };
  const { title, at, level, repeat, lasts } = readReminder(text);
  return { name: 'reminder.create', input: { title, at, level, repeat, ...(lasts && { lasts }) } };
}
/* "abaixa o volume para 15", "turn the volume down to 15". Without the "to" it could be how much to change. */
const CHANGES_IT = /^(?:(?:abaix|aument|diminu|coloc|coloqu|deix|mud|sob|set|turn|put|chang|rais|lower)[a-z]*|down|up)$/, GOES_TO = /(?:^|\s)(?:para|pra|to)\s+(?:o\s+|os\s+)?\d/i;
function readPercent(rest, name, needs) {
  const isTo = GOES_TO.test(rest), left = leftovers(rest).filter(({ word }) => !isTo || !CHANGES_IT.test(word)), numbers = left.filter(({ word }) => /^\d+$/.test(word)), others = left.filter(found => !numbers.includes(found));
  if (!left.length) return { needs };
  if (numbers.length !== 1 || +numbers[0].word > 100) return null;
  return { name, input: { percent: +numbers[0].word }, others: others.map(({ word }) => word) };
}
function readVolume(rest) {
  const read = readPercent(rest, 'volume.set', 'volume');
  return !read || read.needs ? read : read.others.length ? null : { name: read.name, input: read.input };
}
function readBrightness(rest) {
  const read = readPercent(rest, 'brightness.set', 'brightness');
  if (!read || read.needs) return read;
  if (!read.others.length) return { name: read.name, input: read.input };
  const screen = screens.find(({ name }) => { const words = plainWord(name).split(/[^a-z0-9]+/); return read.others.every(word => words.includes(word)) });
  return screen ? { name: read.name, input: { ...read.input, screen: screen.id } } : null;
}
const ORDER_READERS = {
  timer: readTimer, pomodoro: readPomodoro, stopwatch: orderAlone('stopwatch.start'), reminder: readReminderOrder, volume: readVolume, brightness: readBrightness,
  mute: orderAlone('sound.mute', { on: true }), unmute: orderAlone('sound.mute', { on: false }), pause: orderAlone('music.play', { on: false }), play: orderAlone('music.play', { on: true }), next: orderAlone('music.next'), previous: orderAlone('music.previous'),
  microphone: orderAlone('microphone.switch'), awake: orderAlone('awake.switch'), lock: orderAlone('screen.lock'), photo: orderAlone('photo.take')
};

const NOTE_ORDER = /^\s*(?:nota|anotar|anota|anote|note)(?:\s+a[ií](?=[\s,:]|$))?(?:\s*[:,]\s*|\s+|$)/i;
function readNote(text) {
  const start = text.match(NOTE_ORDER);
  if (!start) return null;
  const written = text.slice(start[0].length).trim();
  return written ? { name: 'note.create', input: { text: written } } : { needs: 'note' };
}
/* a tab by its name in any language: "clima", "open weather" */
function readTab(text) {
  const wanted = plainWord(text.trim()).replace(/^(?:abrir|abre|abra|open)\s+(?:(?:o|a|os|as|the)\s+)?/, '');
  const found = wanted && orderedTabs().find(([tab]) => Object.values(LANGUAGES).some(texts => plainWord(texts['tab.' + tab]) === wanted));
  return found ? { name: 'tab.open', input: { tab: found[0] } } : null;
}
/* "apaga o lembrete da luz", "quais meus lembretes": about one that exists, and only an AI finds which */
const ABOUT_A_REMINDER = /\b(?:apag|exclu|remov|cancel|tir[ae]|conclu|termin|finaliz|marc|mud|troc|adi[ae]|pass[ae]|quais|qual|que|quant|mostr|list|delete|remove|cancel|finish|complete|mark|change|move|what|which|show|list|how many)/;
const NOTHING_NAMED = /^(?:me )?(?:d?aquel[ea]s?|disso|daquilo|that|about that|of that)\b.{0,14}$/;
const readAs = (text, { order, at, end }) => {
  // "me lembra de", "remind me to": the small words around belong to the order.
  const [before, after] = [text.slice(0, at), text.slice(end)];
  if (order === 'reminder' && (ABOUT_A_REMINDER.test(plainWord(before)) || NOTHING_NAMED.test(plainWord(after).trim()))) return null;
  return ORDER_READERS[order](order === 'reminder' ? before.replace(/(^|\s)me\s+$/i, '$1') + ' ' + after.replace(/^\s+(?:me\s+)?(?:de|que|to|that|me)\s+/i, ' ') : without(text, { at, end }));
};
/* "lembra que eu moro em Recife": without a time it is a fact to keep, not a reminder. Only Rick keeps those. */
const MEMORY_ORDER = /^\s*(?:(?:lembra|lembre)(?:-se)? (?:de )?que|remember that)\s+/i;
function readMemory(text) {
  const start = cfg.rick?.on && text.match(MEMORY_ORDER), fact = start ? text.slice(start[0].length).trim() : '';
  return fact && !readReminder(fact).at ? { name: 'memory.keep', input: { text: fact } } : null;
}
function readCommand(typed) {
  const text = typed.normalize('NFC');
  const whole = readNote(text) ?? readMemory(text) ?? readTab(text);
  if (whole) return whole;
  const words = wordsIn(text), named = words.filter(({ word }) => orderNamed.has(word)).map(found => ({ ...found, order: orderNamed.get(found.word) }));
  const keeper = named.find(({ order }) => KEEP_WORDS.includes(order));
  for (const found of keeper ? [keeper] : named) { const read = readAs(text, found); if (read) return read }
  if (named.length) return null;
  for (const found of words) {
    const near = nearestOrder(found.word), read = near && readAs(text, { ...found, order: near.order });
    if (read) return { ...read, fixed: near.fixed };
  }
  return null;
}
