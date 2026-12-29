/* What an event has beyond a reminder: how long before it calls, and until when it goes. */

const EARLY_MINUTES = [0, 10, 30, 60, 1440];
const earlyName = minutes => !minutes ? tr('event.on_time') : minutes === 1440 ? tr('event.one_day') : minutesText(minutes);
const earlyText = ({ early }) => early ? tr('event.before', { time: earlyName(early) }) : '';
const earlyChoices = (act, { early = 0 }) => `<div class="seg">${EARLY_MINUTES.map(minutes => option(`${act}:${minutes}`, earlyName(minutes), early === minutes)).join('')}</div>`;

/* minutes from one hour of the day to another, which may be on the next day */
const minutesUntil = ([hours, minutes], [endHours, endMinutes]) => ((endHours - hours) * 60 + endMinutes - minutes + 1440) % 1440;
const untilText = reminder => reminder.lasts ? clockText(endTime(reminder)) : '';

/* Told to call an hour before what starts in twenty minutes, it would ring at once: it takes the longest that still fits. */
function earlyThatFits(early, at, now = Date.now()) {
  const left = (at - now) / MINUTE_MS;
  return left <= 0 || early < left ? early : Math.max(...EARLY_MINUTES.filter(minutes => minutes < left));
}
