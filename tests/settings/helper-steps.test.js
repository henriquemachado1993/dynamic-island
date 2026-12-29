const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load() {
  const begun = [], told = [], ends = [], S = {}, known = {
    S, A: {}, HELPERS: {}, WHEN_HELPED: [(...step) => told.push(step.join(' '))], tr: String, fix: (act, name) => ({ act, name }), draw() {}, askAgain() {}, lookAround: async () => {},
    invoke: (command, { helper }) => { begun.push(command + ' ' + helper); return new Promise(resolve => ends.push(resolve)) }
  };
  return { ...known, begun, told, end: async done => { ends.shift()(done); await tick() }, ...loadScripts(['helper-steps.js'], known, ['helperDoing', 'installFailed', 'leaveLineFix']) };
}

test('a second program asked for meanwhile waits in line and is installed after the first', async () => {
  const { A, S, begun, told, end, helperDoing } = load();
  A.install('codex'); S.confirming = 'install-claude'; A.install('claude');
  assert.deepEqual([begun.join(), helperDoing('codex'), helperDoing('claude'), S.confirming], ['install_helper codex', 'installing', 'queued', '']);
  await end(true);
  assert.deepEqual([begun.at(-1), helperDoing('codex'), helperDoing('claude')], ['install_helper claude', '', 'installing']);
  await end(true);
  assert.deepEqual([told, helperDoing('claude')], [['codex installing true', 'claude installing true'], '']);
});

test('asked for twice, it is installed once, and one in line can be left', async () => {
  const { A, begun, end, helperDoing, leaveLineFix } = load();
  A.install('codex'); A.install('codex'); A.install('claude');
  assert.equal(leaveLineFix('codex'), undefined, 'what has begun goes on');
  assert.equal(leaveLineFix('claude').act, 'leaveline:claude');
  A.leaveline('claude');
  assert.equal(helperDoing('claude'), '');
  await end(true);
  assert.equal(begun.length, 1);
});

test('one that failed still says so while the next goes on, until it is tried again', async () => {
  const { A, end, installFailed } = load();
  A.install('codex'); A.install('claude');
  await end(false);
  assert.deepEqual([installFailed('codex'), installFailed('claude')], [true, false]);
  await end(true);
  A.install('codex');
  assert.equal(installFailed('codex'), false);
});
