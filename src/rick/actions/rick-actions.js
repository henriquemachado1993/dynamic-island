/* What only Rick does, beside the orders anyone can type: what changes or deletes something. */

const goneText = () => tr('rick.gone');
const reminderNamed = ({ id }) => reminders.find(id), noteNamed = ({ id }) => notes.find(id);
const missing = found => input => found(input) ? '' : goneText();
const whenOr = (time, other) => time ? whenText(time) : other;
const putBackReminder = reminder => () => { reminders.put(reminder); settleNotices(); lookAtReminders() };

Object.assign(ISLAND_ACTIONS, {
  'reminder.finish': {
    level: 1, icon: 'bell', needs: 'remind', blocked: missing(reminderNamed), says: input => [reminderNamed(input)?.title ?? goneText(), tr('remind.done')],
    run(input) { const reminder = reminderNamed(input); finishReminder(reminder.id); return putBackReminder(reminder) }
  },
  'reminder.change': {
    level: 1, icon: 'bell', needs: 'remind', blocked: missing(reminderNamed),
    says(input) { const { title, at = null } = reminderNamed(input) ?? { title: goneText() }; return [title, tr('rick.becomes', { what: [input.title ?? title, whenOr(input.at ?? at, tr('rick.no_time'))].join(' · ') })] },
    run(input) {
      const reminder = reminderNamed(input);
      changeReminder(reminder.id, { ...(input.title && { title: input.title }), ...(input.at && { at: input.at, startsAt: input.at, putOff: null }) });
      return putBackReminder(reminder);
    }
  },
  'reminder.delete': {
    level: 3, icon: 'bell', needs: 'remind', blocked: missing(reminderNamed), says(input) { const reminder = reminderNamed(input); return reminder ? [reminder.title, whenOr(shownTime(reminder), tr('rick.no_time'))] : [goneText(), ''] },
    run(input) { const reminder = reminderNamed(input); reminders.remove(reminder.id); settleNotices(); lookAtReminders(); return putBackReminder(reminder) }
  },
  'note.delete': {
    level: 3, icon: 'note', needs: 'notes', blocked: missing(noteNamed), says(input) { const note = noteNamed(input); return note ? [noteTitle(note), noteLines(note).slice(1).join(' ')] : [goneText(), ''] },
    run(input) { const note = noteNamed(input); notes.remove(note.id); return () => notes.put(note) }
  },
  'radio.switch': {
    level: 2, icon: 'wifi', blocked: ({ radio }) => radios?.[radio] == null ? tr('rick.no_radio') : '', says: ({ radio, on }) => [RADIO_LOOKS[radio][1], [tr(on ? 'rick.turn_on' : 'rick.turn_off'), !on && radios ? lostWithout(radio) : ''].filter(Boolean).join('. ')],
    async run({ radio, on }) { if (radios[radio] === on) return null; await switchRadio(radio, on); return () => switchRadio(radio, !on) }
  }
});
