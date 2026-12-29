/* The reminders tab: how many of each kind, a line to write a new one, and the list. */

const LISTS = {
  today: { icon: 'days', has: reminder => isPending(reminder) && !!dueTime(reminder) && (isDue(reminder) || daysAgo(shownTime(reminder)) >= 0) },
  scheduled: { icon: 'alarm', has: reminder => isPending(reminder) && !!dueTime(reminder) },
  important: { icon: 'alert', has: reminder => isPending(reminder) && reminder.level !== 'normal' },
  all: { icon: 'tray', has: isPending },
  done: { icon: 'ok', has: ({ doneAt }) => !!doneAt }
};
let reminderList = 'today', openReminder = '';
const inList = list => reminders.all().filter(LISTS[list].has);
/* what is late comes first, the most serious on top */
const byTime = (a, b) => isDue(b) - isDue(a) || (isDue(a) && bySeriousness(a, b)) || (dueTime(a) ?? Infinity) - (dueTime(b) ?? Infinity) || a.changedAt - b.changedAt || 0;
const listTile = list => `<button class="tile ${list}" data-do="remindlist:${list}" aria-pressed="${reminderList === list}">${I(LISTS[list].icon)}<b>${list === 'done' ? '' : inList(list).length}</b><span>${tr('remind.list_' + list)}</span></button>`;

function reminderWhen(reminder) {
  if (reminder.doneAt) return tr('remind.done_when', { when: whenText(reminder.doneAt) });
  const time = dueTime(reminder), parts = [];
  if (time && !(reminder.putOff && !isEvent(reminder))) parts.push(`<span class="when">${shownWhen(reminder)}</span>`);
  if (reminder.putOff) parts.push(`<span class="when">${tr('remind.put_off_until', { when: whenText(time) })}</span>`);
  else if (reminder.early) parts.push(earlyText(reminder));
  if (reminder.repeat) parts.push(`${I('repeat')}${tr('remind.every_' + reminder.repeat)}`);
  if (reminder.note) parts.push(esc(reminder.note.split('\n')[0]));
  return parts.join('<i class="gap"></i>');
}
const reminderRow = reminder => `<div class="row reminder${isLate(reminder) ? ' late' : ''}"><button class="tick" role="checkbox" aria-checked="${!!reminder.doneAt}" data-do="${reminder.doneAt ? 'unfinish' : 'tickoff'}:${esc(reminder.id)}" aria-label="${tr('remind.done')}" data-tip="${tr('remind.done')}"></button>
  <button class="g" data-do="openreminder:${esc(reminder.id)}"><span class="reminder-title">${levelMark(reminder)}${esc(reminder.title)}</span><small>${reminderWhen(reminder)}</small></button></div>`;
function reminderRows() {
  const found = inList(reminderList).sort(reminderList === 'done' ? (a, b) => b.doneAt - a.doneAt : byTime);
  return found.map(reminderRow).join('') || `<div class="zone">${tr('remind.none_' + reminderList)}</div>`;
}
const remindersPage = () => `<div class="tiles">${Object.keys(LISTS).map(listTile).join('')}</div>
  <input class="field" data-text="newreminder" placeholder="${tr('remind.placeholder')}" autocomplete="off" aria-label="${tr('remind.new')}">
  ${reminderRows()}${undoRow('remind')}`;
PAGE_INSIDE.remind = () => openReminder;
H.remind = () => { const open = reminders.find(openReminder); return open ? reminderForm(open) : remindersPage() };
TAB_BADGES.remind = () => dueReminders().length;
TAB_WIDTHS.remind = () => 560;

/* the list that shows a reminder, starting from the one open */
const listWith = reminder => [reminderList, 'today', 'scheduled', 'all'].find(list => LISTS[list].has(reminder));
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset.text !== 'newreminder' || !e.target.value.trim()) return;
  const added = newReminder(readReminder(e.target.value));
  e.target.value = ''; e.target.blur();
  reminderList = listWith(added);
  // Without a time it would never call: its choices open.
  openReminder = added.at ? '' : added.id; undoing = null;
  lookAtReminders(); draw();
});
LEAVE_PAGE.remind = () => { const wasOpen = !!openReminder; closeReminder(); return wasOpen };
/* the tick is seen, and the row leaves, before the list changes */
const LEAVING_MS = 420;
function tickOff(id) {
  const row = view.querySelector(`[data-do="tickoff:${id}"]`)?.closest('.row');
  if (!row || row.classList.contains('leaving')) return;
  row.classList.add('leaving');
  setTimeout(() => { A.finish(id); draw() }, LEAVING_MS);
}
Object.assign(A, {
  tickoff: tickOff,
  remindlist(list) { reminderList = list; openReminder = ''; undoing = null },
  openreminder(id) { S.exp = 'hub'; S.tab = 'remind'; openReminder = id; pickingDay = false },
  unfinish(id) { changeReminder(id, { doneAt: null }) },
  remindsound() { cfg.remindsound = !cfg.remindsound; store('cfg', cfg); if (!cfg.remindsound) invoke('alarm', { on: false }) }
});
