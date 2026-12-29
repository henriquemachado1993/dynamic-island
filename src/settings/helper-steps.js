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
/* { is_downloading, arrived: { done, total } } of the install going on, from helper_install.rs */
listen('installing', step => { if (S.helperBusy) { S.helperBusy.step = step; draw() } });
const downloadOf = helper => helper && S.helperBusy?.helper === helper && S.helperBusy.step?.is_downloading ? S.helperBusy.step : null;
/* what its row says while something goes on */
function helperSays(helper) {
  const download = downloadOf(helper);
  if (!download) return tr('check.' + helperDoing(helper));
  const { done, total } = download.arrived ?? {};
  return total ? tr('check.downloading', { percent: Math.floor(done * 100 / total), size: Math.max(1, Math.round(total / 1e6)) }) : tr('check.download_begins');
}
/* only what waits or still downloads can be left: an installer stopped halfway leaves things behind */
function cancelFix(helper) {
  if (helperDoing(helper) === 'queued') return fix('leaveline:' + helper, tr('check.cancel'));
  return downloadOf(helper) ? fix('installstop', tr('check.cancel')) : undefined;
}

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
  const busy = S.helperBusy = { helper, doing }; draw();
  const done = await invoke(command, { helper });
  S.helperBusy = null;
  if (doing === 'installing' && !done && !busy.isStopped) S.installsFailed = [...S.installsFailed ?? [], helper];
  nextHelper();
  askAgain();
  await lookAround();
  WHEN_HELPED.forEach(tell => tell(helper, doing, done));
}
/* winget goes on when the island closes: opened again, it waits for what was being installed */
async function goOnInstalling() {
  const helper = await invoke('install_left');
  if (helper) runHelper(helper, 'installing', 'install_go_on');
}
Object.assign(A, {
  install(helper) { runHelper(helper, 'installing', 'install_helper') },
  signin(helper) { runHelper(helper, 'signing_in', 'sign_in_helper') },
  /* told before it ends, or it would look like a failure; too late, it goes on */
  async installstop() { const busy = S.helperBusy; if (!busy) return; busy.isStopped = true; busy.isStopped = !!await invoke('install_stop') },
  leaveline(helper) { helperLine = helperLine.filter(step => step.helper !== helper) }
});
