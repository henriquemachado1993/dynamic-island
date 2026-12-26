/* What Rick does to a timer, a reminder or a note that already exists, always with a way back. */

/* ---------- timers ---------- */
/* by its number or a piece of its name; without either, the only one there is */
const timersMeant = ({ timer }) => !timer ? timers : timers.filter(({ id }) => String(id) === timer).concat(timers.filter(one => plainWord(nameOf(one)).includes(plainWord(timer))));
const timerMeant = input => timersMeant(input)[0];
const oneTimer = input => { const { size } = new Set(timersMeant(input)); return size === 1 ? '' : tr(size ? 'rick.which_timer' : 'hunch.no_timer') };
const timerSays = detail => input => { const timer = timerMeant(input); return [timer ? nameOf(timer) : tr('rick.timer'), detail(input)] };
const pauseTimer = isPaused => ({ id, end }) => switched(!end, isPaused, () => { if (timerBy(id)) A.tpause(id) });
function endTimer(timer) { A.tstop(timer.id); return () => { timers.push(timer); saveTimers() } }
function giveTime({ id }, seconds) { addTime(id, seconds); return () => { if (timerBy(id)) addTime(id, -seconds) } }
const TIMER_CHANGES = { pause: ['common.pause', pauseTimer(true)], resume: ['common.resume', pauseTimer(false)], cancel: ['hunch.timer_gone', endTimer], add: ['', giveTime] };

/* ---------- notes ---------- */
/* a piece of the note is changed, and never all of it: what he was told of a long one is only its start */
function editedNote({ id, old, new: written = '' }) {
  const { text } = notes.find(id);
  if (!old) return { text: [text.trimEnd(), written].filter(Boolean).join('\n') };
  const pieces = text.split(old);
  return pieces.length === 2 ? { text: pieces.join(written) } : { problem: pieces.length < 2 ? 'old is not in the note as it is written: read it again with notes.search' : 'old is there more than once: give a longer piece' };
}
const putBackNote = note => () => notes.put(note);

Object.assign(ISLAND_ACTIONS, {
  'timer.change': {
    level: 1, icon: 'timer', needs: 'focus', blocked: input => oneTimer(input) || (input.change === 'add' && !input.seconds ? 'how many seconds to add?' : ''), says: timerSays(({ change, seconds }) => change === 'add' ? '+' + span(seconds) : tr(TIMER_CHANGES[change][0])),
    run(input) { return TIMER_CHANGES[input.change][1](timerMeant(input), input.seconds) }
  },
  'reminder.putoff': {
    level: 1, icon: 'bell', needs: 'remind', blocked: missing(reminderNamed), says: input => [reminderNamed(input)?.title ?? goneText(), tr('remind.put_off_until', { when: whenText(input.at) })],
    run(input) { const reminder = reminderNamed(input); putOffUntil(reminder.id, input.at); return putBackReminder(reminder) }
  },
  'reminder.reopen': {
    level: 1, icon: 'bell', needs: 'remind', blocked: missing(reminderNamed), says: input => [reminderNamed(input)?.title ?? goneText(), tr('rick.reopened')],
    run(input) { const reminder = reminderNamed(input); A.unfinish(reminder.id); return putBackReminder(reminder) }
  },
  'note.change': {
    level: 1, icon: 'note', needs: 'notes', blocked: input => missing(noteNamed)(input) || (editedNote(input).problem ?? ''), says: input => { const note = noteNamed(input); return [note ? noteTitle(note) : goneText(), input.new || tr('rick.piece_out')] },
    run(input) { const note = noteNamed(input); notes.put({ ...note, text: editedNote(input).text, writtenAt: Date.now() }); return putBackNote(note) }
  },
  'note.pin': {
    level: 1, icon: 'pin', needs: 'notes', blocked: missing(noteNamed), says: input => { const note = noteNamed(input); return [note ? noteTitle(note) : goneText(), tr(input.on ? 'clip.pin' : 'clip.unpin')] },
    run(input) { const note = noteNamed(input); notes.put({ ...note, pinned: input.on }); return putBackNote(note) }
  }
});
