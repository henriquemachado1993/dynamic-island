/* The conversations of other days, which Rust keeps in a file (past.rs): what the user chose about them, and the list as
   the settings show it. */

/* zero is for good */
const KEEPS_PAST_FOR = [7, 30, 90, 0], PAST_DAY_MS = 86400000;
const pastChoice = () => ({ is_on: cfg.rick.keepsPast, days: cfg.rick.pastDays });
COMPUTER_ACTIONS['talk.find'] = { level: 0 };

/* { id, at, user, done, you }, the newest first, or null while they are being read. `id` is also when it was */
let pastTalks = null;
async function readPast() { pastTalks = await invoke('rick_past', { days: cfg.rick.pastDays }) ?? []; draw() }
async function forgetPast(ids) {
  dropTalksHere(ids);
  if (!await invoke('rick_past_forget', { ids })) flash('failed', 8000, { text: tr('rick.past_stuck') });
  await readPast();
}
/* [day, talks], as "2026-12-24" */
const pastDays = () => [...Map.groupBy(pastTalks ?? [], ({ at }) => at.slice(0, 10))];
const pastOlderThan = days => days ? (pastTalks ?? []).filter(({ id }) => id < Date.now() - days * PAST_DAY_MS) : [];
function pastDayName(day) {
  const [today, yesterday] = [0, 1].map(back => localTime(addDays(Date.now(), -back)).slice(0, 10));
  return day === today ? tr('rick.past_today') : day === yesterday ? tr('rick.past_yesterday') : new Date(day + 'T12:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
}
/* 'timer.create {"seconds":60}' as the user reads it. What was cut or came from outside has only a name, and says nothing. */
function pastDeed(done) {
  try { const at = done.indexOf(' '), { what, detail } = lookOf({ name: done.slice(0, at), input: JSON.parse(done.slice(at + 1)) }); return [what, detail].filter(Boolean).join(' · ') } catch { return '' }
}
const pastAnswer = ({ you, done }) => you || done.map(pastDeed).filter(Boolean).join(', ');
