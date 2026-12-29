/* The chosen day, beside the month: what it has, and a line to write something new on it. */

function dayTitle(day) {
  const time = +setClock(day, 12);
  if (Math.abs(daysAgo(time)) <= 1) return dayText(time);
  return upperFirst(dateText(day, { weekday: 'long', day: 'numeric', month: 'short' }).replace('-feira', '').replace('.', ''));
}
const isGoneDay = day => daysAgo(+day) > 0;

function entryDetails({ reminder, place }) {
  const { level, repeat, putOff, note: written, doneAt } = reminder, waits = place === 'current' && !doneAt;
  const parts = [waits && isLate(reminder) && tr('event.late'), waits && putOff && tr('remind.put_off_until', { when: lowerFirst(whenText(putOff)) }), level !== 'normal' && tr('remind.' + level), earlyText(reminder), repeat && tr('remind.every_' + repeat), written && esc(written.split('\n')[0])];
  return parts.filter(Boolean).join(' · ');
}
function entryRow(entry) {
  const { reminder, time, place } = entry, id = esc(reminder.id), isDone = !!reminder.doneAt, details = entryDetails(entry);
  const look = ['row entry', reminder.level, (isDone || place === 'gone') && 'over', place === 'current' && isLate(reminder) && 'late'].filter(Boolean).join(' ');
  const tick = place === 'current' ? `<button class="tick" role="checkbox" aria-checked="${isDone}" data-do="${isDone ? 'unfinish' : 'finish'}:${id}" aria-label="${tr('remind.done')}" data-tip="${tr('remind.done')}"></button>` : '';
  return `<div class="${look}"><time>${clockText(time)}${reminder.lasts ? `<small>${clockText(time + reminder.lasts * MINUTE_MS)}</small>` : ''}</time><u class="${reminder.level}"></u><button class="g" data-do="editevent:${id}"><b>${esc(reminder.title)}</b>${details ? `<small>${details}</small>` : ''}</button>${tick}</div>`;
}
/* what is already gone gets nothing new */
function dayAgenda(day) {
  const rows = entriesOf(day).map(entryRow).join(''), isGone = isGoneDay(day);
  return `<div class="agenda"><div class="month-head"><b class="g">${dayTitle(day)}</b>${isGone ? '' : bt('newevent', 'plus', tr('event.new'), 'n sm')}</div>
    <div class="day-list">${rows || `<div class="zone">${tr('event.none')}</div>`}</div>${undoRow('remind')}
    ${isGone ? '' : `<input class="field" data-text="newevent" placeholder="${tr('event.placeholder')}" autocomplete="off" aria-label="${tr('event.new')}">`}</div>`;
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset.text !== 'newevent' || !e.target.value.trim()) return;
  const added = newReminder(readReminder(e.target.value, new Date(), dayInView()));
  e.target.value = ''; e.target.blur();
  undoing = null; showDay(new Date(added.at));
  lookAtReminders(); draw();
});
