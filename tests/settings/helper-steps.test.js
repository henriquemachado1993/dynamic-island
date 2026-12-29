const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load(answers = {}) {
  const begun = [], told = [], ends = [], heard = {}, S = {}, known = {
    S, A: {}, HELPERS: {}, WHEN_HELPED: [(...step) => told.push(step.join(' '))], tr: (key, told) => key + (told ? ' ' + Object.values(told) : ''), listen: (event, act) => { heard[event] = act }, fix: (act, name) => ({ act, name }), draw() {}, askAgain() {}, lookAround: async () => {},
    invoke: (command, { helper } = {}) => { if (command in answers) return Promise.resolve(answers[command]); begun.push(command + ' ' + helper); return new Promise(resolve => ends.push(resolve)) }
  };
  return { ...known, heard, begun, told, end: async done => { ends.shift()(done); await tick() }, ...loadScripts(['helper-steps.js'], known, ['helperDoing', 'installFailed', 'cancelFix', 'helperSays', 'goOnInstalling']) };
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
  const { A, begun, end, helperDoing, cancelFix } = load();
  A.install('codex'); A.install('codex'); A.install('claude');
  assert.equal(cancelFix('codex'), undefined, 'what has begun goes on');
  assert.equal(cancelFix('claude').act, 'leaveline:claude');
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

const COMING = { is_downloading: true, arrived: { done: 51e6, total: 208e6 } };
test('a download says how much has come and can be cancelled, but not what is already being installed', async () => {
  const { A, heard, cancelFix, helperSays } = load();
  A.install('codex');
  assert.equal(helperSays('codex'), 'check.installing');
  heard.installing(COMING);
  assert.deepEqual([helperSays('codex'), cancelFix('codex').act, cancelFix('claude')], ['check.downloading 24,208', 'installstop', undefined]);
  heard.installing({ is_downloading: true, arrived: null });
  assert.equal(helperSays('codex'), 'check.download_begins');
  heard.installing({ is_downloading: false, arrived: null });
  assert.deepEqual([helperSays('codex'), cancelFix('codex')], ['check.installing', undefined]);
});

test('an install that was cancelled is not a failure, and one that could not be cancelled may still fail', async () => {
  for (const isStopped of [true, false]) {
    const { A, heard, end, installFailed, helperDoing } = load({ install_stop: isStopped });
    A.install('codex'); heard.installing(COMING);
    await A.installstop(); await end(false);
    assert.deepEqual([installFailed('codex'), helperDoing('codex')], [!isStopped, '']);
  }
});

test('an install left going when the island closed is shown again, and waited for', async () => {
  const left = load({ install_left: 'ollama' }), none = load({ install_left: null });
  await left.goOnInstalling(); await none.goOnInstalling();
  assert.deepEqual([left.begun, left.helperDoing('ollama'), none.begun], [['install_go_on ollama'], 'installing', []]);
  await left.end(true);
  assert.deepEqual(left.told, ['ollama installing true']);
});
