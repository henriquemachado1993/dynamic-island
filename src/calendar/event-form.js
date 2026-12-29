/* An event being written or changed, beside the month where its day is picked. Nothing counts before it is saved. */

/* { id, title, clock, until, early, level, repeat, problem }, with the hours as [hours, minutes] */
let eventDraft = null;
const clockOf = time => { const date = new Date(time); return [date.getHours(), date.getMinutes()] };
const clockName = clock => clock ? `${p2(clock[0])}:${p2(clock[1])}` : '';
const REPEAT_NAMES = { '': 'remind.repeat_never', daily: 'event.day', workdays: 'event.workdays', weekly: 'event.week', monthly: 'event.month', yearly: 'event.year' };

function emptyEvent(day) {
  const clock = clockOf(usualTime(day));
  return { id: '', title: '', clock, until: [(clock[0] + 1) % 24, clock[1]], early: 10, level: 'attention', repeat: '' };
}
const draftOf = reminder => ({ ...reminder, early: reminder.early ?? 0, clock: clockOf(reminder.at), until: reminder.lasts ? clockOf(endTime(reminder)) : null });

const draftSeg = (part, choices) => `<div class="seg${part === 'level' ? ' levels' : ''}">${choices.map(([value, name]) => `<button class="${part === 'level' ? value : ''}" data-do="eventset:${part}=${value}" aria-pressed="${eventDraft[part] === value}">${name}</button>`).join('')}</div>`;
const draftLine = (name, inside) => `<div class="event-line"><small>${name}</small>${inside}</div>`;
const clockField = (name, clock, label, placeholder = '') => `<input class="field clock" data-text="${name}" value="${clockName(clock)}" placeholder="${placeholder}" autocomplete="off" aria-label="${label}">`;
const eventForm = (draft, day) => `<div class="agenda event-form"><div class="month-head">${bt('leaveevent', 'earlier', tr('event.back'), 'n sm')}<b class="g">${dayTitle(day)}</b>${draft.id ? bt('dropevent', 'trash', tr('event.delete'), 'n sm') : ''}</div>
  <input class="field name" data-text="eventtitle" value="${esc(draft.title)}" placeholder="${tr('event.name')}" autocomplete="off" aria-label="${tr('event.name')}">
  ${draftLine(tr('remind.time'), `<div class="r">${clockField('eventclock', draft.clock, tr('event.starts'))}<small>${tr('event.until')}</small>${clockField('eventuntil', draft.until, tr('event.ends'), tr('event.no_end'))}</div>`)}
  ${draftLine(tr('event.call'), earlyChoices('eventearly', draft))}
  ${draftLine(tr('remind.level'), draftSeg('level', ['normal', 'attention', 'urgent'].map(level => [level, tr('remind.' + level)])))}
  ${draftLine(tr('remind.repeat'), draftSeg('repeat', Object.entries(REPEAT_NAMES).map(([repeat, name]) => [repeat, tr(name)])))}
  <div class="r event-end"><span class="g hint${draft.problem ? ' warned' : ''}">${draft.problem ? tr(draft.problem) : ''}</span><button class="p a fix" data-do="saveevent">${tr('event.save')}</button></div></div>`;

/* ---------- saving ---------- */
function eventOf({ title, clock, until, early, level, repeat }, day) {
  const at = +setClock(day, ...clock);
  return { title: title.trim() || tr('event.one'), at, lasts: until ? minutesUntil(clock, until) : 0, early, level, repeat };
}
/* what is still true of the reminder it was: where its repetition started, and a notice put off */
function changedEvent(old, event) {
  const isSameHour = old.at === event.at, isSameCall = isSameHour && (old.early ?? 0) === event.early;
  return {
    ...event, early: isSameCall ? event.early : earlyForNew(event), startsAt: isSameHour && old.repeat === event.repeat ? old.startsAt : event.at,
    putOff: isSameCall ? old.putOff : null, doneAt: isSameHour ? old.doneAt : null
  };
}
const earlyForNew = ({ early, at, repeat }) => repeat ? early : earlyThatFits(early, at);
function saveEvent() {
  const old = reminders.find(eventDraft.id), event = eventOf(eventDraft, dayInView());
  if (event.at <= Date.now() && event.at !== old?.at) eventDraft.problem ||= 'event.gone';
  if (eventDraft.problem) return;
  if (old) changeReminder(old.id, changedEvent(old, event)); else { newReminder({ ...event, early: earlyForNew(event) }); lookAtReminders() }
  eventDraft = null; undoing = null;
}

/* ---------- typing ---------- */
/* another start takes the end along, so that it lasts the same */
function moveStart(clock) {
  const { clock: before, until } = eventDraft, end = until && asMinutes(clock) + minutesUntil(before, until);
  Object.assign(eventDraft, { clock, until: until && [Math.floor(end / 60) % 24, end % 60] });
}
document.addEventListener('input', e => { if (eventDraft && e.target.dataset.text === 'eventtitle') eventDraft.title = e.target.value });
document.addEventListener('focusout', e => {
  const part = { eventclock: 'clock', eventuntil: 'until' }[e.target.dataset?.text];
  if (!part || !eventDraft) return;
  const typed = e.target.value.trim(), clock = readClock(typed), isEmptyEnd = part === 'until' && !typed;
  eventDraft.problem = clock || isEmptyEnd ? '' : 'event.wrong_clock';
  if (clock && part === 'clock') moveStart(clock); else if (clock || isEmptyEnd) eventDraft.until = clock;
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !['eventtitle', 'eventclock', 'eventuntil'].includes(e.target.dataset.text)) return;
  e.target.blur(); A.saveevent(); draw();
});
/* copied from an e-mail or a message, it stays open meanwhile */
HOLDS_OPEN.push(() => S.tab === 'now' && showCal && !!eventDraft);
Object.assign(A, {
  newevent() { eventDraft = emptyEvent(dayInView()); typeIn('eventtitle') },
  /* the day in view becomes the one of the event, which may not be where it was touched */
  editevent(id) { const reminder = reminders.find(id); showDay(new Date(reminder.at)); eventDraft = draftOf(reminder) },
  leaveevent() { eventDraft = null },
  eventset(choice) { const [part, value] = choice.split('='); eventDraft[part] = value },
  eventearly(minutes) { eventDraft.early = +minutes },
  saveevent() { saveEvent() },
  dropevent() { const { id } = eventDraft; eventDraft = null; deleteReminder(id) }
});
