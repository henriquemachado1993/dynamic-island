/* One reminder open: its text, day, time, how much it matters and how often it repeats. */

let pickingDay = false;
const weekend = now => addDays(now, (6 - now.getDay() + 7) % 7 || 7);
const DAY_CHOICES = { today: now => now, tomorrow: now => addDays(now, 1), weekend, next_week: now => nextWeekday(now, 1) };
const TIME_CHOICES = ['09:00', '14:00', '19:00'];
const option = (act, name, on) => `<button data-do="${act}" aria-pressed="${!!on}">${name}</button>`;

function dayChoices({ at }) {
  const now = new Date(), known = Object.entries(DAY_CHOICES).find(([, day]) => at && isSameDay(at, day(now)))?.[0];
  return `<div class="seg">${option('remindday:', tr('remind.no_day'), !at)}${Object.keys(DAY_CHOICES).map(choice => option('remindday:' + choice, tr('remind.' + choice), choice === known)).join('')}<button data-do="pickday" aria-pressed="${!!at && !known}" aria-expanded="${pickingDay}" aria-label="${tr('remind.pick_day')}" data-tip="${tr('remind.pick_day')}">${at && !known ? dayText(at) : I('days')}</button></div>
    ${pickingDay ? monthGrid({ dayAct: date => `remindday:${+date}`, chosen: at && new Date(at), todayAct: month && 'thismonth' }) : ''}`;
}
/* a time that is not one of the usual ones shows in the field, as the chosen one */
const isUsual = at => TIME_CHOICES.includes(clockText(at));
const timeChoices = ({ at, lasts }) => `<div class="r time-line"><div class="seg">${TIME_CHOICES.map(clock => option('remindtime:' + clock, clock, clockText(at) === clock)).join('')}</div>
  <input class="field clock${isUsual(at) ? '' : ' on'}" data-text="remindtime" value="${isUsual(at) ? '' : clockText(at)}" placeholder="${tr('remind.other')}" autocomplete="off" aria-label="${tr('remind.time')}"><small>${tr('event.until')}</small><input class="field clock" data-text="remindend" value="${untilText({ at, lasts })}" placeholder="${tr('event.no_end')}" autocomplete="off" aria-label="${tr('event.ends')}"></div>`;
const levelChoices = ({ level }) => `<div class="seg levels">${['normal', 'attention', 'urgent'].map(choice => `<button class="${choice}" data-do="remindlevel:${choice}" aria-pressed="${level === choice}">${tr('remind.' + choice)}</button>`).join('')}</div>`;
const repeatChoices = ({ repeat }) => `<div class="seg">${['', ...Object.keys(REPEATS)].map(choice => option('remindrepeat:' + choice, tr('remind.repeat_' + (choice || 'never')), repeat === choice)).join('')}</div>`;
const choiceLine = (name, choices) => `<div class="choice-line"><small>${name}</small>${choices}</div>`;

const reminderForm = reminder => `<div class="reminder-form">
  <div class="reminder-head">${bt('closereminder', 'back', tr('remind.close'), 'n sm')}<div class="card"><input class="field name" data-text="remindtitle" value="${esc(reminder.title)}" autocomplete="off" aria-label="${tr('remind.title')}"><input class="field" data-text="remindnote" value="${esc(reminder.note)}" placeholder="${tr('remind.note')}" autocomplete="off" aria-label="${tr('remind.note')}"></div>${bt('dropreminder', 'trash', tr('remind.delete'), 'n sm')}</div>
  ${choiceLine(tr('remind.day'), dayChoices(reminder))}
  ${reminder.at ? choiceLine(tr('remind.time'), timeChoices(reminder)) : ''}
  ${reminder.at ? choiceLine(tr('event.call'), earlyChoices('remindearly', reminder)) : ''}
  ${choiceLine(tr('remind.level'), levelChoices(reminder))}
  <div class="hint">${tr('remind.about_' + reminder.level)}</div>
  ${reminder.at ? choiceLine(tr('remind.repeat'), repeatChoices(reminder)) : ''}</div>`;

/* another day keeps the time of day */
function moveToDay(day) {
  const { at } = reminders.find(openReminder), moment = at ? new Date(at) : null;
  const kept = moment && setClock(day, moment.getHours(), moment.getMinutes());
  setTime(openReminder, +(kept > new Date() || (kept && !isSameDay(day, Date.now())) ? kept : usualTime(day)));
}
function moveToClock(clock) {
  const { at } = reminders.find(openReminder);
  setTime(openReminder, +setClock(at, ...clock));
}
document.addEventListener('input', e => {
  const part = { remindtitle: 'title', remindnote: 'note' }[e.target.dataset.text];
  if (part) reminders.put({ ...reminders.find(openReminder), [part]: e.target.value });
});
document.addEventListener('focusout', e => {
  if (e.target.dataset?.text !== 'remindtime' || !reminders.find(openReminder)?.at) return;
  const clock = readClock(e.target.value);
  if (clock && e.target.value !== clockText(reminders.find(openReminder).at)) moveToClock(clock);
});
document.addEventListener('focusout', e => {
  const { at } = reminders.find(openReminder) ?? {}, typed = e.target.value?.trim();
  if (e.target.dataset?.text !== 'remindend' || !at) return;
  const end = readClock(typed);
  if (end || !typed) changeReminder(openReminder, { lasts: end ? minutesUntil(clockOf(at), end) : 0 });
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !['remindtitle', 'remindnote', 'remindtime', 'remindend'].includes(e.target.dataset.text)) return;
  e.target.blur(); draw();
});
/* one without a name has nothing to remind of */
function closeReminder() {
  const reminder = reminders.find(openReminder);
  if (reminder && !reminder.title.trim()) reminders.put({ ...reminder, title: tr('remind.one') });
  openReminder = '';
}
function deleteReminder(id) {
  const reminder = reminders.find(id);
  reminders.remove(id);
  settleNotices(); lookAtReminders();
  offerUndo('remind', tr('remind.deleted', { name: esc(reminder.title) }), () => { reminders.put(reminder); lookAtReminders() });
}
Object.assign(A, {
  closereminder: closeReminder,
  dropreminder() { const id = openReminder; openReminder = ''; deleteReminder(id) },
  pickday() { pickingDay = !pickingDay; month = 0 },
  remindday(choice) {
    pickingDay = false;
    if (!choice) return changeReminder(openReminder, { at: null, startsAt: null, putOff: null, repeat: '', early: 0, lasts: 0 });
    moveToDay(DAY_CHOICES[choice]?.(new Date()) ?? new Date(+choice));
  },
  remindtime(clock) { moveToClock(readClock(clock)) },
  remindearly(minutes) { const { at } = reminders.find(openReminder); changeReminder(openReminder, { early: earlyThatFits(+minutes, at), putOff: null }) },
  remindlevel(level) { changeReminder(openReminder, { level }) },
  remindrepeat(repeat) { changeReminder(openReminder, { repeat }) }
});
