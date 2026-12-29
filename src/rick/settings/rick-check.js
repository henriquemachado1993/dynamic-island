/* Rick in the checkup: whether an AI he uses can answer, and one button for what is missing. */

/* what is already known without spending a request: his last test, and what the programs said of themselves */
const lacksSignIn = id => isSignedOut(id) || id === 'claude' && usage?.error === 'login' || id === 'grok' && !findings.grok_ready;
function checkRick() {
  const name = 'Rick', solve = fix('sub:rickai', tr('check.solve'));
  if (!mindsFound) return { name, state: 'wait', text: tr('check.checking') };
  const able = mindsReady().filter(({ id }) => !lacksSignIn(id)), [main] = mindsInUse();
  if (able.length) return { name, state: 'ok', text: able.map(({ id }) => mindName(id)).join(', ') };
  // The quick requests work without any AI, so that may be all this user wants.
  if (!main) return cfg.rick.hunch ? { name, state: 'optional', text: tr('check.rick_simple'), fix: fix('sub:rickai', tr('common.view')) } : { name, state: 'missing', text: tr('rick.start_no_ai'), fix: solve };
  const signsIn = SIGNS_IN_WITH[main.id], doing = helperDoing(signsIn);
  if (doing) return { name, state: 'wait', text: tr('check.' + doing), fix: leaveLineFix(signsIn) };
  if (mindUsable(main.id)) return { name, state: 'missing', text: tr('rick.fail_signed_out', { ai: mindName(main.id) }), fix: fix('signin:' + signsIn, tr('check.sign_in')) };
  return { name, state: 'missing', text: nextStep(main.id)?.text ?? tr('rick.none_ready'), fix: solve };
}
