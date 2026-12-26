/* Does an action the AI asked for, once Rust let it through. The list the AI sees is in src-tauri/src/rick/catalog.rs. */

function inputFor(name, { when, ...input }) {
  if (when) input.at = +new Date(when);
  return name === 'reminder.create' ? { at: null, repeat: '', level: 'normal', ...input } : input;
}
/* told to the AI, which corrects itself, so these are in English */
function wrongInput(name, { at, repeat }) {
  if (at && at <= Date.now()) return `that time has passed, now is ${localTime(Date.now())}`;
  return name === 'reminder.create' && repeat && !at ? 'one that repeats needs a time' : '';
}
/* what the page shows of an action. `facts` comes from Rust, for what is done to the computer: names, folders, sizes */
function lookOf({ name, input: given, facts }) {
  const { icon, says, whole, rows, isTable } = COMPUTER_ACTIONS[name] ?? ISLAND_ACTIONS[name], input = inputFor(name, given), [what, detail] = says(input, facts);
  return { icon, what, detail, whole: whole?.(input, facts) ?? [], rows: rows?.(facts) ?? [], isTable: !!isTable };
}
/* done in Rust, which keeps how to take it back */
function computerAct({ undo, ...told }) {
  const { icon, what, detail, rows } = lookOf(told);
  return { icon, what, detail: detail || rows.map(([name]) => name).join(', '), undo: undo == null ? null : () => invoke('rick_undo', { number: undo }) };
}
/* what is wrong with it, before the user is asked about it */
function checkForRick({ name, input: given }) {
  if (RICK_LOOKS[name]) return '';
  const input = inputFor(name, given), reason = wrongInput(name, input) || whyNot({ name, input });
  return reason === goneText() ? 'there is no such id: look it up first with reminders.list, notes.search or github.look' : reason;
}
/* thrown by an action that finds out only while it is done, such as a place that does not exist: the reason is told */
class CannotDo extends Error {}
/* returns { result } or { error }, and keeps in `acts` what the user can see and undo */
async function doForRick({ name, input: given }, acts) {
  try {
    if (RICK_LOOKS[name]) return { result: await RICK_LOOKS[name](given) };
    const input = inputFor(name, given), error = checkForRick({ name, input: given });
    if (error) return { error };
    const { icon, says, run, isSilent } = ISLAND_ACTIONS[name], [what, detail] = says(input), undo = await run(input);
    if (!isSilent) acts.push({ icon, what, detail, undo });
    return { result: 'done' };
  } catch (reason) { if (reason instanceof CannotDo) return { error: reason.message }; console.error('rick', name, reason); return { error: 'it did not work' } }
}
