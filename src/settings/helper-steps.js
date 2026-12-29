/* Installing a program and signing in to it. These are long, so one goes at a time and the others wait in line: asking
   for a second one is never lost. The rows that show them are in checkup.js and mind-setup.js. */

/* [{ helper, doing, command }], the next one first. `doing` is 'installing' or 'signing_in'. */
let helperLine = [];
/* 'installing', 'signing_in', 'queued' or nothing */
function helperDoing(helper) {
  if (!helper) return '';
  if (S.helperBusy?.helper === helper) return S.helperBusy.doing;
  return helperLine.some(step => step.helper === helper) ? 'queued' : '';
}
const installFailed = helper => !!S.installsFailed?.includes(helper);
const forgetFailed = helper => { S.installsFailed = (S.installsFailed ?? []).filter(other => other !== helper) };
/* only what has not begun can be left: an installer stopped halfway leaves things behind */
const leaveLineFix = helper => helperDoing(helper) === 'queued' ? fix('leaveline:' + helper, tr('check.cancel')) : undefined;

/* some packages bring another one, which asks for the permission of an administrator */
function installTerms(helper) {
  const { brings } = HELPERS[helper];
  return tr('check.install_terms', HELPERS[helper]) + (brings ? ' ' + tr('check.brings', HELPERS[brings]) : '');
}

function runHelper(helper, doing, command) {
  S.confirming = '';
  if (helperDoing(helper)) return;
  forgetFailed(helper);
  helperLine.push({ helper, doing, command });
  return nextHelper();
}
/* its row says what is going on until the program ends */
async function nextHelper() {
  if (S.helperBusy || !helperLine.length) return draw();
  const { helper, doing, command } = helperLine.shift();
  S.helperBusy = { helper, doing }; draw();
  const done = await invoke(command, { helper });
  S.helperBusy = null;
  if (doing === 'installing' && !done) S.installsFailed = [...S.installsFailed ?? [], helper];
  nextHelper();
  askAgain();
  await lookAround();
  WHEN_HELPED.forEach(tell => tell(helper, doing, done));
}
Object.assign(A, {
  install(helper) { runHelper(helper, 'installing', 'install_helper') },
  signin(helper) { runHelper(helper, 'signing_in', 'sign_in_helper') },
  leaveline(helper) { helperLine = helperLine.filter(step => step.helper !== helper) }
});
