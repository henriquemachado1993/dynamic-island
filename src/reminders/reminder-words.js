/* Reads a reminder as people write it: "pagar academia amanhã 10h !!", "call Ana every Monday at 9am".
   Portuguese and English are always understood, whatever the language of the island. */

const DAYTIMES = { morning: 9, afternoon: 14, evening: 19 };
const DAYTIME_WORDS = { morning: '(?:de|da) manh[aã]|in the morning', afternoon: '(?:[aà]|de|da) tarde|in the afternoon', evening: '(?:[aà]|de|da) noite|in the evening|tonight' };
const alone = (words, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}/:])(?:${words})(?![\\p{L}\\p{N}/:])`, flags);
const WEEKDAY_WORDS = [['domingo', 'sunday'], ['segunda', 'monday'], ['ter[cç]a', 'tuesday'], ['quarta', 'wednesday'], ['quinta', 'thursday'], ['sexta', 'friday'], ['s[aá]bado', 'saturday']];
/* "segunda" is also "second": it is a day only after "na", with "-feira", before a time or at the end */
const weekdayForms = ([portuguese, english], before) => alone(`(?:${before})(?:(?:${portuguese})(?:-feira)?|${english}s?)`);
const looseWeekday = ([portuguese, english]) => new RegExp(`${alone(`${portuguese}-feira|${english}`).source}|(?<![\\p{L}\\p{N}])${portuguese}(?=\\s*$|\\s+(?:[aàá]s\\s|\\d|de manh|[aà] (?:tarde|noite)))`, 'iu');

/* `text` loses each part that is understood */
function wordTaker(text) {
  const taker = { text, take(form) { const found = taker.text.match(form); if (found) taker.text = taker.text.replace(form, ' '); return found } };
  return taker;
}
const setClock = (date, hours, minutes = 0) => { const day = new Date(date); day.setHours(hours, minutes, 0, 0); return day };
const addDays = (date, days) => { const day = new Date(date); day.setDate(day.getDate() + days); return day };
const nextWeekday = (now, weekday) => addDays(now, (weekday - now.getDay() + 7) % 7 || 7);

function takeLevel(words) {
  const marks = words.take(/(?<=^|\s)!{1,3}(?=\s|$)|!{2,3}$/)?.[0];
  if (words.take(alone('urgente|urgent')) || marks?.length > 1) return 'urgent';
  return words.take(alone('importante|important')) || marks ? 'attention' : 'normal';
}
/* returns [repeat, weekday] */
function takeRepeat(words) {
  const weekday = WEEKDAY_WORDS.findIndex(names => words.take(weekdayForms(names, 'tod[oa]s? (?:[oa]s )?|every ')));
  if (weekday >= 0) return ['weekly', weekday];
  const FORMS = { workdays: 'dias [uú]teis|todo dia [uú]til|(?:every )?weekdays?|every workday', daily: 'todo(?:s os)? dias?|diariamente|every ?day|daily', weekly: 'toda(?:s as)? semanas?|semanalmente|every week|weekly', monthly: 'todo(?:s os)? m[eê]s(?:es)?|mensalmente|every month|monthly', yearly: 'todo(?:s os)? anos?|anualmente|every year|yearly' };
  return [Object.keys(FORMS).find(repeat => words.take(alone(FORMS[repeat]))) ?? '', -1];
}
function takeDelay(words, now) {
  const found = words.take(alone('(?:em|daqui a|in) (\\d+|uma?|an?) ?(min(?:utos?|utes?|s)?|h(?:oras?|ours?)?|dias?|days?|semanas?|weeks?)'));
  if (!found) return null;
  const amount = parseInt(found[1], 10) || 1, unit = found[2].toLowerCase();
  if (/^[ds]|^w/.test(unit)) return { day: addDays(now, amount * (/^d/.test(unit) ? 1 : 7)) };
  return { moment: new Date(+now + amount * (unit.startsWith('m') ? 60000 : 3600000)) };
}
function takeDate(words, now) {
  const found = words.take(/(?<![\p{L}\p{N}/])(?:(?:em|no dia|dia|on) )?(\d{1,2})\/(\d{2})(?:\/(\d{4}|\d{2}))?(?![\p{L}\p{N}/])/iu);
  if (found) {
    const [day, month] = locale() === 'en-US' ? [+found[2], +found[1]] : [+found[1], +found[2]];
    const year = found[3] ? +found[3] % 2000 + 2000 : now.getFullYear(), date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1) return null;
    return !found[3] && date < setClock(now, 0) ? new Date(year + 1, month - 1, day) : date;
  }
  const monthDay = words.take(alone('(?:no )?dia (\\d{1,2})|on the (\\d{1,2})(?:st|nd|rd|th)'));
  if (!monthDay) return null;
  const day = +(monthDay[1] ?? monthDay[2]);
  for (let ahead = 0; ahead < 12; ahead++) { const date = new Date(now.getFullYear(), now.getMonth() + ahead, day); if (date.getDate() === day && date >= setClock(now, 0)) return date }
  return null;
}
function takeDay(words, now) {
  if (words.take(alone('depois de amanh[aã]|(?:the )?day after tomorrow'))) return addDays(now, 2);
  if (words.take(alone('(?<!de )amanh[aã]|tomorrow'))) return addDays(now, 1);
  if (words.take(alone('hoje|today'))) return now;
  if (words.take(alone('(?:na )?(?:semana que vem|pr[oó]xima semana)|next week'))) return nextWeekday(now, 1);
  const weekday = WEEKDAY_WORDS.findIndex(names => words.take(weekdayForms(names, 'n[ao] (?:pr[oó]xim[ao] )?|pr[oó]xim[ao] |nest[ea] |on |next |this ')) || words.take(looseWeekday(names)));
  return weekday >= 0 ? nextWeekday(now, weekday) : takeDate(words, now);
}
/* "15h às 16h30", "das 14 às 16", "from 9 to 5": only the start is left to be read, and what comes back is how many
   minutes it lasts. One that could be something else, such as "dia 5 às 16h", is left as it is. */
const CLOCK_FORM = '\\d{1,2}(?:[:h]\\d{2}|h)?(?: ?[ap]m)?', HAS_UNIT = /[:hm]/i;
const CLOCK_RANGE = alone(`(?<!dia )(das |from )?(?:[àa]s |at |@ ?)?(${CLOCK_FORM})(?: ?([-–]) ?| (at[ée] [àa]s|[àa]s|at[ée]|a|to|until|till) )(${CLOCK_FORM})`);
function isClockRange([, opening, start, dash, link, end]) {
  if (opening) return true;
  if (HAS_UNIT.test(start)) return HAS_UNIT.test(end) || !!dash || !/^(?:a|to)$/i.test(link);
  return HAS_UNIT.test(end) && (!!dash || /^to$/i.test(link));
}
const asMinutes = clock => clock && clock[0] * 60 + clock[1];
function takeLength(words) {
  const found = words.text.match(CLOCK_RANGE);
  if (!found || !isClockRange(found)) return 0;
  const [whole, , start, , , end] = found, half = end.match(/[ap]m$/i)?.[0], borrows = half && !HAS_UNIT.test(start);
  let from = asMinutes(readClock(start + (borrows ? half : ''))), to = asMinutes(readClock(end));
  if (from == null || to == null) return 0;
  // "11 to 1pm" starts in the morning, and "9 to 5" ends in the afternoon.
  if (borrows && from >= to) from = asMinutes(readClock(start));
  if (!HAS_UNIT.test(end) && to < from && to < 720) to += 720;
  words.text = words.text.replace(whole, ` ${Math.floor(from / 60)}:${String(from % 60).padStart(2, '0')} `);
  return (to - from + 1440) % 1440;
}
/* returns [hours, minutes] */
function takeClock(words) {
  if (words.take(alone('(?:ao )?meio[- ]dia|(?:at )?noon'))) return [12, 0];
  const found = words.take(alone('(?:[aàá]s |at |@ ?)?(\\d{1,2})(?::|h)(\\d{2})(?: ?(am|pm))?|(?:[aàá]s |at |@ ?)?(\\d{1,2}) ?(?:h|(am|pm))|(?:às |at |@ ?)(\\d{1,2})(?: horas?)?'));
  const daytime = Object.keys(DAYTIME_WORDS).find(name => words.take(alone(DAYTIME_WORDS[name])));
  if (!found) return daytime ? [DAYTIMES[daytime], 0] : null;
  const half = (found[3] ?? found[5])?.toLowerCase(), hours = +(found[1] ?? found[4] ?? found[6]), minutes = +(found[2] ?? 0);
  // "8h da noite" is as good as "8pm".
  const isLate = half === 'pm' || (!half && hours < 12 && !!daytime && daytime !== 'morning'), clock = half || isLate ? hours % 12 + (isLate ? 12 : 0) : hours;
  return clock < 24 && minutes < 60 ? [clock, minutes] : null;
}

/* when no time was given: 9 in the morning, or the next full hour if that is past, without leaving the day */
const LAST_HOUR = 23;
function usualTime(day, now = new Date()) {
  const morning = setClock(day, DAYTIMES.morning);
  if (morning > now) return morning;
  return now.getHours() < LAST_HOUR ? setClock(now, now.getHours() + 1) : setClock(now, LAST_HOUR, 59);
}
/* the first time of one that repeats: with the day almost over, it starts on the next one */
function firstTime(day, isWeekly, now) {
  const isOver = now.getHours() === LAST_HOUR && day.toDateString() === now.toDateString();
  return usualTime(isOver ? addDays(day, isWeekly ? 7 : 1) : day, now);
}
const isWeekend = date => date.getDay() % 6 === 0;
const onWorkday = date => isWeekend(date) ? onWorkday(addDays(date, 1)) : date;
/* `usualDay` is the one meant when none is written */
function readReminder(text, now = new Date(), usualDay = null) {
  const words = wordTaker(text), lasts = takeLength(words), level = takeLevel(words), [repeat, weekday] = takeRepeat(words), delay = takeDelay(words, now);
  const told = weekday >= 0 ? addDays(now, (weekday - now.getDay() + 7) % 7) : delay?.day ?? (delay ? null : takeDay(words, now)), day = told ?? (delay ? null : usualDay), clock = delay?.moment ? null : takeClock(words);
  let at = delay?.moment ?? null;
  if (clock) {
    at = setClock(day ?? now, ...clock);
    if (at <= now && (!told || weekday >= 0)) at = addDays(at, weekday >= 0 ? 7 : 1);
  } else if (!at && repeat) at = firstTime(repeat === 'workdays' ? onWorkday(day ?? now) : day ?? now, weekday >= 0, now);
  else if (!at && day) at = usualTime(day, now);
  if (at && repeat === 'workdays') at = onWorkday(at);
  const title = words.text.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '') || text.trim();
  return { title, level, repeat, at: at && +at, lasts: at ? lasts : 0 };
}
/* what is typed as a time alone: "9", "930", "9:30", "9h30", "9pm" */
function readClock(text) {
  const found = text.trim().toLowerCase().match(/^(\d{1,2})(?:\s*[:h.]?\s*(\d{2}))?\s*h?\s*(am|pm)?$/);
  if (!found) return null;
  const hours = found[3] ? +found[1] % 12 + (found[3] === 'pm' ? 12 : 0) : +found[1], minutes = +(found[2] ?? 0);
  return hours < 24 && minutes < 60 ? [hours, minutes] : null;
}
