/* Reminders: when each is due, putting off, repeating and finishing. One that asks for attention stays on the closed
   island until it is answered; an urgent one also rings and comes back. */

Object.assign(P, {
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>', alarm: '<circle cx="12" cy="13.500" r="6.500"/><path d="M12 10v3.500l2.500 1.500M3.500 7.500l3-3M20.500 7.500l-3-3M7.500 18.500 6 20.500M16.500 18.500l1.500 2"/>',
  repeat: '<path d="M5 11V9.500A2.500 2.500 0 0 1 7.500 7H19M16 4l3 3-3 3M19 13v1.500a2.500 2.500 0 0 1-2.500 2.500H5M8 20l-3-3 3-3"/>', days: '<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v3.500M15.500 3.500v3.500M8.500 14h.01M12 14h.01M15.500 14h.01"/>'
});
const reminders = collection('reminders');
/* what this computer already announced, by the time it was due: another one would announce it too */
let announcedDue = load('remindertold', {});

const MINUTE_MS = 60000, COMES_BACK_MS = 5 * MINUTE_MS, RINGS_AT_MOST = 10, LOOKS_AT_LEAST_EVERY = 30000, DONE_KEPT = 100;
const remindersOn = () => tabOn('remind');
/* An event is a reminder that calls some minutes before it starts (`early`) or has an end (`lasts`, in minutes). */
const isEvent = ({ early, lasts }) => !!(early || lasts);
const dueTime = ({ at, putOff, early = 0 }) => putOff ?? (at && at - early * MINUTE_MS);
/* when it is, for whoever reads: the hour of an event stays the same while its notice is put off */
const shownTime = reminder => isEvent(reminder) ? reminder.at : dueTime(reminder);
const endTime = ({ at, lasts = 0 }) => at + lasts * MINUTE_MS;
const isPending = ({ doneAt }) => !doneAt;
const isDue = (reminder, now = Date.now()) => isPending(reminder) && !!dueTime(reminder) && dueTime(reminder) <= now;
/* one that already called, before starting or while it goes on, is not late */
const isLate = (reminder, now = Date.now()) => isDue(reminder, now) && (!isEvent(reminder) || endTime(reminder) <= now);
const LEVEL_ORDER = ['urgent', 'attention', 'normal'];
/* most serious first, then the longest waiting */
const bySeriousness = (a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || dueTime(a) - dueTime(b);
const dueReminders = () => reminders.all().filter(reminder => isDue(reminder)).sort(bySeriousness);
/* what holds the closed island until answered */
const insistentReminders = () => remindersOn() ? dueReminders().filter(({ level }) => level !== 'normal') : [];

/* ---------- repeating ---------- */
function addMonths(start, months) {
  const date = new Date(start), day = date.getDate();
  date.setDate(1); date.setMonth(date.getMonth() + months);
  // The 31st falls on the last day of a shorter month, and is back on the next.
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return date;
}
const REPEATS = { daily: (start, n) => addDays(start, n), workdays: (start, n) => addDays(start, n), weekly: (start, n) => addDays(start, n * 7), monthly: addMonths, yearly: (start, n) => addMonths(start, n * 12) };
function nextTime({ at, startsAt = at, repeat }, now = Date.now()) {
  for (let n = 1; ; n++) {
    const time = REPEATS[repeat](new Date(startsAt), n);
    if (time > at && time > now && !(repeat === 'workdays' && isWeekend(time))) return +time;
  }
}

/* ---------- changing ---------- */
const newReminder = given => reminders.add({ title: '', note: '', level: 'normal', repeat: '', early: 0, lasts: 0, at: null, startsAt: given.at ?? null, putOff: null, doneAt: null, ...given });
function changeReminder(id, change) {
  const reminder = reminders.find(id);
  if (!reminder) return;
  reminders.put({ ...reminder, ...change });
  settleNotices(); lookAtReminders();
}
const setTime = (id, at) => changeReminder(id, { at, startsAt: at, putOff: null });
const putOffUntil = (id, time) => changeReminder(id, { putOff: +time });
const finished = reminder => reminder.repeat && reminder.at ? { at: nextTime(reminder), putOff: null } : { doneAt: Date.now(), putOff: null };
function finishReminder(id) {
  const reminder = reminders.find(id);
  if (!reminder) return;
  changeReminder(id, finished(reminder));
  reminders.all().filter(({ doneAt }) => doneAt).sort((a, b) => b.doneAt - a.doneAt).slice(DONE_KEPT).forEach(old => reminders.remove(old.id));
  offerUndo('remind', tr('remind.finished', { name: esc(reminder.title) }), () => { reminders.put(reminder); lookAtReminders() });
}

/* ---------- announcing ---------- */
const NOTICE_MS = 20000;
/* an urgent one that was sent away returns after a while; while on screen it rings now and then */
const returnsAt = new Map();
let ringing = { id: '', count: 0, at: 0 };
const soundAlarm = () => invoke('alarm', { on: true });
const hushAlarm = () => { invoke('alarm', { on: false }); ringing.id = '' };
const isAnnounced = reminder => announcedDue[reminder.id] === dueTime(reminder);
function markAnnounced(found) {
  const known = new Set(reminders.all().map(({ id }) => id));
  announcedDue = Object.fromEntries([...Object.entries(announcedDue).filter(([id]) => known.has(id)), ...found.map(reminder => [reminder.id, dueTime(reminder)])]);
  store('remindertold', announcedDue);
}
function announceUrgent(reminder) {
  returnsAt.set(reminder.id, Infinity);
  // No time limit: it stays until answered or sent away.
  flash('remindurgent', 0, { ids: [reminder.id] });
}
function announceDue(now = Date.now()) {
  const due = dueReminders(), fresh = due.filter(reminder => !isAnnounced(reminder));
  const urgent = due.filter(reminder => reminder.level === 'urgent' && !(returnsAt.get(reminder.id) > now)), others = fresh.filter(({ level }) => level !== 'urgent');
  if (fresh.length) markAnnounced(fresh);
  if (fresh.some(({ level }) => level !== 'normal')) S.first = 'remind';
  if (others.length) {
    if (cfg.remindsound && others.some(({ level }) => level === 'attention') && allowed('remind')) soundAlarm();
    flash('remind', NOTICE_MS, { ids: others.map(({ id }) => id) });
  }
  urgent.forEach(announceUrgent);
}
function ringUrgent(now = Date.now()) {
  if (S.note?.k !== 'remindurgent' || !cfg.remindsound) return;
  const [id] = S.note.data.ids;
  if (ringing.id !== id) ringing = { id, count: 0, at: 0 };
  if (ringing.count >= RINGS_AT_MOST || now - ringing.at < MINUTE_MS) return;
  ringing = { id, count: ringing.count + 1, at: now };
  soundAlarm();
}
/* sent away without an answer, or answered somewhere else */
const isRemindNotice = notice => notice?.k === 'remind' || notice?.k === 'remindurgent';
function sendUrgentAway(notice) {
  hushAlarm();
  notice.data.ids.forEach(id => returnsAt.set(id, Date.now() + COMES_BACK_MS));
  lookAtReminders();
}
function settleNotices() {
  const isOver = notice => isRemindNotice(notice) && !notice.data.ids.some(id => { const reminder = reminders.find(id); return reminder && isDue(reminder) });
  waiting = waiting.filter(notice => !isOver(notice));
  reminders.all().filter(reminder => !isDue(reminder)).forEach(({ id }) => returnsAt.delete(id));
  if (isOver(S.note)) { hushAlarm(); next() }
}

/* An event that tells only once is finished by itself when it is over, or a weekly one would never call again. Not while
   its notice is still to be seen. */
const endsAlone = reminder => reminder.level === 'normal' && !!reminder.lasts && isDue(reminder) && isAnnounced(reminder);
function finishWhatIsOver(now = Date.now()) {
  const inNotice = new Set([S.note, ...waiting].filter(isRemindNotice).flatMap(({ data }) => data.ids));
  reminders.all().filter(reminder => endsAlone(reminder) && endTime(reminder) <= now && !inNotice.has(reminder.id)).forEach(reminder => reminders.put({ ...reminder, ...finished(reminder) }));
}

/* It wakes when something is due, and at least twice a minute because a sleeping computer stops the clock. With
   nothing scheduled it does not wake at all. */
let reminderTimer = 0;
function lookAtReminders() {
  clearTimeout(reminderTimer);
  if (!remindersOn()) return;
  announceDue(); ringUrgent(); finishWhatIsOver();
  const now = Date.now(), times = reminders.all().filter(reminder => isPending(reminder) && dueTime(reminder)).map(reminder => {
    if (!isDue(reminder, now)) return dueTime(reminder);
    if (endsAlone(reminder)) return Math.max(endTime(reminder), now + LOOKS_AT_LEAST_EVERY);
    return reminder.level === 'urgent' ? Math.min(returnsAt.get(reminder.id) ?? now, now + LOOKS_AT_LEAST_EVERY) : Infinity;
  });
  const nearest = Math.min(...times);
  if (nearest < Infinity) reminderTimer = setTimeout(() => { lookAtReminders(); draw() }, Math.min(Math.max(nearest - now, 200), LOOKS_AT_LEAST_EVERY));
}
SENT_AWAY.remindurgent = sendUrgentAway;
SENT_AWAY.remind = hushAlarm;
SWITCHED.remind = () => {
  if (remindersOn()) return lookAtReminders();
  clearTimeout(reminderTimer); hushAlarm(); returnsAt.clear();
  waiting = waiting.filter(notice => !isRemindNotice(notice));
  if (isRemindNotice(S.note)) next();
};
