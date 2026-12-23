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
/* what is wrong with it, before the user is asked about it */
function checkForRick({ name, input: given }) {
  if (RICK_LOOKS[name]) return '';
  const input = inputFor(name, given), reason = wrongInput(name, input) || whyNot({ name, input });
  return reason === goneText() ? 'there is no such id: look it up with reminders.list or notes.search first' : reason;
}
/* returns { result } or { error }, and keeps in `acts` what the user can see and undo */
async function doForRick({ name, input: given }, acts) {
  try {
    if (RICK_LOOKS[name]) return { result: RICK_LOOKS[name](given) };
    const input = inputFor(name, given), error = checkForRick({ name, input: given });
    if (error) return { error };
    const { icon, says, run } = ISLAND_ACTIONS[name], [what, detail] = says(input);
    acts.push({ icon, what, detail, undo: await run(input) });
    return { result: 'done' };
  } catch (reason) { console.error('rick', name, reason); return { error: 'it did not work' } }
}
