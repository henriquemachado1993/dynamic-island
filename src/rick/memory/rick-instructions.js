/* How the user wants Rick to act, in words of their own, and the routines: one request that stands for several steps.
   Only this page writes them. They change neither the actions nor what needs permission (gate.rs never reads them). */

const LONGEST_INSTRUCTIONS = 2000;
const rickInstructions = collection('rickinstructions'), rickRoutines = collection('rickroutines');
const GENERAL = 'general';
const generalInstructions = () => ({ id: GENERAL, text: '', isOnlyHere: false, ...rickInstructions.find(GENERAL) });
const isWholeRoutine = ({ says, steps }) => !!says.trim() && !!steps.trim();
/* what goes with a request; Rust leaves it out for an AI that is not to know it */
function instructionsToTell() {
  const { text, isOnlyHere } = generalInstructions();
  return { text, is_only_here: !!isOnlyHere, routines: rickRoutines.all().filter(isWholeRoutine).map(({ says, steps }) => ({ says, steps })) };
}

/* ---------- the page ---------- */
P.lines = '<path d="M5 6.500h14M5 12h14M5 17.500h9"/>';
/* the id of the one being written, and whether it is about to be deleted */
let openRoutine = '', isDroppingRoutine = false;
const lettersLeft = text => tr('rick.rules_letters', { n: text.length, most: LONGEST_INSTRUCTIONS });
const routineRow = ({ id, name, says }) => `<button class="row" data-do="routine:${esc(id)}"><span class="g wrap">${esc(name.trim() || says.trim() || tr('rick.routine_unnamed'))}${says.trim() ? `<small>“${esc(says)}”</small>` : ''}</span>${I('more')}</button>`;
const routineField = (field, routine, label, hint) => `<label class="form-line"><span>${tr(label)}</span><input class="field" data-text="rickroutine" data-part="${field}" value="${esc(routine[field])}" placeholder="${tr(hint)}" autocomplete="off"></label>`;
const routinePage = routine => `<div class="part-head">${bt('routineback', 'back', tr('rick.back'), 'n sm')}${partTitle(tr('rick.routine'), tr('rick.routine_hint'))}</div>
  ${routineField('name', routine, 'rick.routine_name', 'rick.routine_name_hint')}${routineField('says', routine, 'rick.routine_says', 'rick.routine_says_hint')}
  <textarea class="field rules-text" data-text="rickroutine" data-part="steps" maxlength="${LONGEST_INSTRUCTIONS}" placeholder="${tr('rick.routine_steps_hint')}" aria-label="${tr('rick.routine_steps')}">${esc(routine.steps)}</textarea>
  <div class="hint">${tr('rick.routine_asks')}</div>
  ${inCard(isDroppingRoutine ? deleteRow('routinedrop', tr('rick.routine_drop')) : `<button class="row" data-do="routineask">${I('trash')}<span class="g">${tr('rick.routine_drop_name')}</span></button>`)}`;
function instructionsPage() {
  const { text, isOnlyHere } = generalInstructions();
  return partTitle(tr('rick.part_rules'), tr('rick.rules_hint')) + undoRow('set')
    + `<textarea class="field rules-text" data-text="rickrules" maxlength="${LONGEST_INSTRUCTIONS}" placeholder="${tr('rick.rules_placeholder')}" aria-label="${tr('rick.part_rules')}">${esc(text)}</textarea><div class="hint rules-left">${lettersLeft(text)}</div>`
    + inCard(rowSaying(tr('rick.rules_only_here'), tr('rick.rules_only_here_hint'), switchFor('ruleshere', isOnlyHere, tr('rick.rules_only_here'))))
    + `<div class="group-name">${tr('rick.routines')}</div>` + inCard(rickRoutines.all().map(routineRow).join('') + `<button class="row" data-do="routinenew">${I('plus')}<span class="g">${tr('rick.routine_new')}</span></button>`)
    + `<div class="hint">${tr('rick.rules_no_leave')}</div>`;
}
RICK_PARTS.rickrules = { opens() { openRoutine = ''; isDroppingRoutine = false }, draw: () => { const routine = rickRoutines.find(openRoutine); return routine ? routinePage(routine) : instructionsPage() } };

document.addEventListener('input', ({ target }) => {
  const { text, part } = target.dataset ?? {};
  if (text === 'rickrules') { rickInstructions.put({ ...generalInstructions(), text: target.value }); view.querySelector('.rules-left').textContent = lettersLeft(target.value) }
  else if (text === 'rickroutine') rickRoutines.put({ ...rickRoutines.find(openRoutine), [part]: target.value });
  else return;
  // The field already shows this: rebuilding it would lose the caret.
  html = V[key()]();
});
/* one left empty was only a click */
const leaveRoutine = () => { const routine = rickRoutines.find(openRoutine); if (routine && ![routine.name, routine.says, routine.steps].some(text => text.trim())) rickRoutines.remove(openRoutine); openRoutine = ''; isDroppingRoutine = false };
Object.assign(A, {
  ruleshere() { const general = generalInstructions(); rickInstructions.put({ ...general, isOnlyHere: !general.isOnlyHere }) },
  routine(id) { openRoutine = id },
  routinenew() { openRoutine = rickRoutines.add({ name: '', says: '', steps: '' }).id },
  routineback() { leaveRoutine() },
  routineask() { isDroppingRoutine = true },
  routinedrop() { const routine = rickRoutines.find(openRoutine); rickRoutines.remove(openRoutine); leaveRoutine(); offerUndo('set', tr('rick.routine_dropped'), () => rickRoutines.put(routine)) }
});
