/* The calendar of the first tab, open from the date: the month at one side and the chosen day at the other. */

let showCal = false, chosenDay = null;
const dayInView = () => chosenDay ?? new Date();
function showDay(day) { chosenDay = isSameDay(day, Date.now()) ? null : day; month = monthsAway(day) }
function calendarPage() {
  // Without the reminders there is nobody to call: only the month is left.
  if (!remindersOn()) return monthGrid({ todayAct: month && 'thismonth' });
  const start = gridStart(), day = dayInView();
  return `<div class="calendar">${monthGrid({ dayAct: date => `calday:${+date}`, chosen: day, marks: marksBetween(start, addDays(start, GRID_DAYS)), todayAct: (month || chosenDay) && 'caltoday' })}${eventDraft ? eventForm(eventDraft, day) : dayAgenda(day)}</div>`;
}
function leaveCalendar() { month = 0; showCal = false; chosenDay = eventDraft = null }

TAB_WIDTHS.now = () => showCal && remindersOn() ? CARD_WIDTH : 460;
const insideNow = PAGE_INSIDE.now;
PAGE_INSIDE.now = () => insideNow?.() || (showCal ? 'calendar' : '');
LEAVE_PAGE.now = () => { const wasOpen = showCal; if (eventDraft) eventDraft = null; else leaveCalendar(); return wasOpen };
Object.assign(A, {
  cal() { const wasOpen = showCal; leaveCalendar(); showCal = !wasOpen; undoing = null },
  calday(time) { showDay(new Date(+time)); undoing = null; if (eventDraft) eventDraft.problem = '' },
  caltoday() { showDay(new Date()) }
});
