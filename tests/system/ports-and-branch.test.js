const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
const base = (heard, asked, answers) => ({
  P: {}, A: {}, S: {}, tr: (key, blanks) => key + (blanks?.n ?? ''), esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: act => `<button data-do="${act}">`, draw() {}, flash: kind => asked.push(kind),
  listen: (event, hear) => { heard[event] = hear }, invoke: async (command, given) => { asked.push([command, { ...given }]); return answers[command] }
});
const site = { port: 3000, process: 7, name: 'node', kind: 'site', project: '<shop>', can_stop: true }, database = { port: 5432, process: 9, name: 'postgres', kind: 'database', project: '', can_stop: false };
function loadPorts({ coder = true, answers = {} } = {}) {
  const heard = {}, asked = [], known = { ...base(heard, asked, answers), codes: () => coder };
  return { ...known, heard, asked, ...loadScripts(['ports.js'], known, ['portsCard', 'askPorts']) };
}

test('ports are read only for who writes code, while their page is open', () => {
  const coder = loadPorts(), other = loadPorts({ coder: false });
  coder.askPorts(true); coder.askPorts(false); other.askPorts(true);
  assert.deepEqual([...coder.asked, ...other.asked].map(([, given]) => given.wanted), [true, false, false]);
});

test('a database has no page to open, and what cannot be ended has no button', () => {
  const { heard, portsCard } = loadPorts();
  heard.ports([site, database]);
  assert.deepEqual(portsCard().match(/data-do="[^"]*"/g), ['data-do="openport:3000"', 'data-do="stopport:3000"']);
  assert.match(portsCard(), /&lt;shop>/);
});

test('ending asks first, says which program it meant, and tells when it failed', async () => {
  const { A, heard, asked, portsCard } = loadPorts({ answers: { stop_port: false } });
  heard.ports([site]);
  A.stopport('3000');
  assert.match(portsCard(), /ports\.stop_ask/);
  assert.deepEqual(asked, []);
  A.endport('3000'); await tick();
  assert.deepEqual(asked, [['stop_port', { port: 3000, process: 7 }], 'failed']);
  assert.match(portsCard(), /3000/);
});

function loadBranch(branch, github = { mine: [] }, clock = Date) {
  const heard = {}, asked = [], known = { Date: clock, ...base(heard, asked, { branch_of: branch }), github, githubOn: () => !!github, pullState: () => ['redo', 'moving', '5/8'] };
  return { asked, ...loadScripts(['agent-branch.js'], known, ['branchLine', 'pullGlance']) };
}
const session = { folder: 'D:\\shop', seenAt: 1 }, pull = { number: 128, repository: 'Acme/Shop', branch: 'feat/cart', url: 'u' };

test('the branch is asked once, however often the card is drawn', async () => {
  const { branchLine, asked } = loadBranch({ name: 'feat/<cart>', repository: '', unsent: 2 });
  branchLine(session); await tick(); branchLine(session);
  assert.match(branchLine({ ...session, seenAt: Date.now() + 1 }), /feat\/&lt;cart>.*branch\.unsent2/);
  assert.equal(asked.length, 1);
});

test('a branch that was never sent is told apart from one with nothing to send', async () => {
  for (const [unsent, text] of [[null, /never_sent/], [0, /all_sent/]]) {
    const { branchLine } = loadBranch({ name: 'a', repository: '', unsent });
    branchLine(session); await tick();
    assert.match(branchLine(session), text);
  }
});

test('the pull request shown is of that branch in that repository', async () => {
  for (const [mine, shown] of [[pull, true], [{ ...pull, branch: 'other' }, false], [{ ...pull, repository: 'acme/api' }, false]]) {
    const { pullGlance } = loadBranch({ name: 'feat/cart', repository: 'acme/shop', unsent: 0 }, { mine: [mine] });
    pullGlance(session); await tick();
    assert.equal(/#128/.test(pullGlance(session)), shown);
  }
});

test('outside a repository, or with GitHub off, nothing is shown', async () => {
  const none = loadBranch(null); none.branchLine(session); await tick();
  assert.equal(none.branchLine(session) + none.pullGlance(session), '');
  const off = loadBranch({ name: 'feat/cart', repository: 'acme/shop', unsent: 0 }, null); off.pullGlance(session); await tick();
  assert.equal(off.pullGlance(session), '');
});

test('the branch is asked again after something new, however long the conversation, and not without it', async () => {
  const clock = { time: 1000, now: () => clock.time }, { branchLine, asked } = loadBranch({ name: 'a', repository: '', unsent: 0 }, null, clock);
  const long = { folder: 'D:\\shop', seenAt: 1000, log: Array(240) };
  branchLine(long); await tick();
  for (const [time, seenAt, times] of [[20000, 15000, 2], [40000, 15000, 2], [60000, 50000, 3]]) {
    clock.time = time; branchLine({ ...long, seenAt }); await tick();
    assert.equal(asked.length, times);
  }
});
