/* A reminder that is due: the notice, the closed island that stays until it is answered, and its card. */

const LEVEL_MARKS = { urgent: '!!!', attention: '!', normal: '' };
const levelMark = ({ level }) => LEVEL_MARKS[level] && `<i class="level ${level}">${LEVEL_MARKS[level]}</i>`;
const PUT_OFF_MINUTES = [5, 10, 30, 60];
const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clockText = time => dateText(new Date(time), { hour: '2-digit', minute: '2-digit' });
/* "Hoje, 14:30", "Amanhã, 09:00" or "15/01, 09:00" */
function dayText(time) {
  const days = -daysAgo(time), name = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(days, 'day');
  if (Math.abs(days) <= 1) return name[0].toUpperCase() + name.slice(1);
  const isThisYear = new Date(time).getFullYear() === new Date().getFullYear();
  return dateText(new Date(time), { day: '2-digit', month: '2-digit', ...(isThisYear ? {} : { year: '2-digit' }) });
}
const whenText = time => `${dayText(time)}, ${clockText(time)}`;
const shownWhen = reminder => whenText(shownTime(reminder)) + (reminder.lasts ? `–${clockText(endTime(reminder))}` : '');
/* on its card, an event still to start says so */
const cardWhen = reminder => isEvent(reminder) && reminder.at > Date.now() ? tr('event.begins', { when: lowerFirst(shownWhen(reminder)) }) : shownWhen(reminder);

const levelName = ({ level }) => tr(level === 'normal' ? 'remind.one' : 'remind.' + level);
let puttingOff = '';
const minutesText = minutes => minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
const putOffChoices = ({ id }) => puttingOff === id
  ? `<input class="field" data-text="putoff" data-id="${esc(id)}" placeholder="${tr('remind.how_long')}" autocomplete="off" aria-label="${tr('remind.put_off')}">${bt('putoffother:', 'x', tr('check.cancel'), 'n sm')}`
  : `<small>${tr('remind.put_off')}</small><div class="seg">${PUT_OFF_MINUTES.map(minutes => `<button data-do="putoff:${esc(id)},${minutes}">${minutesText(minutes)}</button>`).join('')}<button data-do="putofftomorrow:${esc(id)}">${tr('remind.tomorrow')}</button><button data-do="putoffother:${esc(id)}">${tr('remind.other')}</button></div>`;
const dueCard = (reminder, extra = '') => `<div class="r"><span class="b due-sign">${I(reminder.level === 'urgent' ? 'alarm' : 'bell')}</span><div class="g"><small class="due-level">${levelName(reminder)} · ${cardWhen(reminder)}</small><b class="due-title">${esc(reminder.title)}</b>${reminder.note ? `<small class="due-note">${esc(reminder.note)}</small>` : ''}</div>
  <button class="p a due-done" data-do="finish:${esc(reminder.id)}">${tr('remind.done')}</button>${extra}</div><div class="r put-off">${putOffChoices(reminder)}</div>`;

const DUE_WIDTH = 480;
const noticed = data => data.ids.map(id => reminders.find(id)).filter(reminder => reminder && isDue(reminder)).sort(bySeriousness);
const severalNotice = found => note(I('bell'), tr('remind.count', { n: found.length }), esc(found.map(({ title }) => title).join(', ')), `<button class="p" style="flex:none" data-do="reminders">${tr('common.view')}</button>`, 420);
function dueNotice() {
  const found = noticed(S.note.data);
  if (found.length > 1) return severalNotice(found);
  return found.length ? `<div class="x note due ${found[0].level} fresh" style="--w:${DUE_WIDTH}px">${dueCard(found[0])}</div>` : '';
}
V.remind = V.remindurgent = dueNotice;
/* the strip of the open island has room for the usual answer only */
N.remind = N.remindurgent = data => {
  const found = noticed(data), [first] = found;
  if (!first) return [I('bell'), '', ''];
  if (found.length > 1) return [I('bell'), tr('remind.count', { n: found.length }), esc(found.map(({ title }) => title).join(', ')), `<button class="p" data-do="reminders">${tr('common.view')}</button>`];
  return [I(first.level === 'urgent' ? 'alarm' : 'bell'), esc(first.title), clockText(shownTime(first)), `<button class="p" data-do="putoff:${esc(first.id)},10">+10 min</button><button class="p a" data-do="finish:${esc(first.id)}">${tr('remind.done')}</button>`];
};
RANK.remindurgent = 5; RANK.remind = 3;
EACH_COUNTS.add('remind').add('remindurgent');

/* ---------- closed, until answered ---------- */
V['c-remind'] = () => { const [first, ...others] = insistentReminders(); return C(`${I(first.level === 'urgent' ? 'alarm' : 'bell')}<span class="due-short">${esc(first.title)}</span><span class="num due-side">${others.length ? '+' + others.length : clockText(shownTime(first))}</span>`) };
summary.remind = () => { const [first, ...others] = insistentReminders(); return [`<span class="due-icon ${first.level}">${I(first.level === 'urgent' ? 'alarm' : 'bell')}</span>`, esc(first.title), others.length ? '+' + others.length : clockText(shownTime(first))] };
V['x-remind'] = () => {
  const [first, ...others] = insistentReminders();
  if (!first) return V['x-hub']();
  return `<div class="x due ${first.level}" style="--w:${DUE_WIDTH + 40}px">${dueCard(first, hub())}${others.length ? `<div class="pane list">${others.map(reminderRow).join('')}</div>` : ''}</div>`;
};
/* red or amber all over, so it is seen from the corner of the eye */
function toneOfIsland(shown) {
  if (S.exp || S.drop) return '';
  if (shown === 'remind' || shown === 'remindurgent') return noticed(S.note.data)[0]?.level ?? '';
  return shown === 'c-remind' ? insistentReminders()[0].level : '';
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset.text !== 'putoff') return;
  const time = parseTimer(e.target.value), { id } = e.target.dataset;
  e.target.blur();
  if (time) { puttingOff = ''; putOffUntil(id, Date.now() + time.seconds * 1000); leaveAnswered() }
  draw();
});
/* the card closes once nothing on it waits for an answer */
function leaveAnswered() { if (S.exp === 'remind' && !insistentReminders().length) S.exp = null }
Object.assign(A, {
  finish(id) { finishReminder(id); leaveAnswered() },
  putoff(choice) { const [id, minutes] = choice.split(','); putOffUntil(id, Date.now() + minutes * MINUTE_MS); leaveAnswered() },
  putofftomorrow(id) { putOffUntil(id, setClock(addDays(new Date(), 1), DAYTIMES.morning)); leaveAnswered() },
  putoffother(id) { puttingOff = id; if (id) typeIn('putoff') },
  reminders() { S.exp = 'hub'; A.tab('remind'); reminderList = 'today'; openReminder = ''; if (isRemindNotice(S.note)) dismiss() }
});
