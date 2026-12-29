/* What falls on each day of the calendar: the reminders and events, and the times of one that repeats. */

/* at most this many days from one time to the next, to skip the years already gone */
const DAYS_BETWEEN = { daily: 1, workdays: 1, weekly: 7, monthly: 31, yearly: 366 };
function repeatedTimes({ at, startsAt, repeat }, from, to) {
  const start = new Date(startsAt ?? at), times = [];
  for (let n = Math.max(0, Math.floor((from - start) / (DAYS_BETWEEN[repeat] * DAY_MS)) - 1); ; n++) {
    const time = REPEATS[repeat](start, n);
    if (time >= to) return times;
    if (time >= from && !(repeat === 'workdays' && isWeekend(time))) times.push(+time);
  }
}
function timesBetween(reminder, from, to) {
  if (!reminder.at) return [];
  if (reminder.repeat) return repeatedTimes(reminder, from, to);
  const time = shownTime(reminder);
  return time >= from && time < to ? [time] : [];
}
/* of one that repeats, only the time it waits for can be finished: before it is gone, after it is still to come */
function placeInTime({ at, repeat }, time) {
  if (!repeat || time === at) return 'current';
  return time < at ? 'gone' : 'ahead';
}
const entriesBetween = (from, to) => reminders.all()
  .flatMap(reminder => timesBetween(reminder, +from, +to).map(time => ({ reminder, time, place: placeInTime(reminder, time) })))
  .sort((a, b) => a.time - b.time);
const entriesOf = day => entriesBetween(setClock(day, 0), setClock(addDays(day, 1), 0));

/* the level of each thing still to do, by day, for the dots */
function marksBetween(from, to) {
  const marks = new Map();
  for (const { reminder, time, place } of entriesBetween(from, to)) {
    if (!isPending(reminder) || place === 'gone') continue;
    const day = new Date(time).toDateString();
    marks.set(day, [...(marks.get(day) ?? []), reminder.level]);
  }
  return marks;
}
