const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

const settle = () => new Promise(done => setImmediate(done));
function load({ log = false, size = 0, broken = false } = {}) {
  const asked = [], hears = {}, cfg = { log }, A = { sub() {} }, SUB = {};
  const console = { error() {} };
  const T_ = { core: { invoke: async (command, given) => { asked.push([command, given && { ...given }]); if (broken) throw new Error('no'); return size } } };
  const known = {
    T_, cfg, A, SUB, console, window: { addEventListener: (type, act) => { hears[type] = act } }, invoke: T_.core.invoke, store() {}, draw() {}, tr: String, I: String,
    back: String, toggle: (label, on, act) => `[${act} ${on}]`
  };
  loadScripts(['problem-log.js'], known, ['noteProblem']);
  return { asked, hears, cfg, A, SUB, console, noted: () => asked.filter(([command]) => command === 'note_problem').map(([, given]) => given) };
}

test('it starts off, and off nothing is told', () => {
  assert.match(readSource('app.js'), /const cfg = \{[^\n]*log: false/);
  const { asked, hears, console } = load();
  hears.error({ error: new Error('x') }); console.error('weather', 'failed');
  assert.deepEqual(asked, []);
});

test('on, it takes errors of the page, lost promises and what the console was told', () => {
  const { asked, hears, console, noted } = load({ log: true });
  assert.deepEqual(asked[0], ['switch_problem_log', { on: true }]);
  hears.error({ error: new TypeError('a is not a function') }); hears.unhandledrejection({ reason: 'denied' }); console.error('install_update', 'no signature');
  assert.deepEqual(noted().map(({ place }) => place), ['page', 'page', 'install_update']);
  assert.match(noted()[0].what, /^TypeError: a is not a function\nat /);
  assert.equal(noted()[2].what, 'no signature');
});

test('what an error quotes is left out: it may be a note or a message', () => {
  const { console, noted } = load({ log: true });
  let problem;
  try { JSON.parse('my "very" secret note') } catch (error) { problem = error }
  console.error('records', problem);
  assert.doesNotMatch(noted()[0].what, /secret|very/);
  console.error('page', new TypeError("reading 'length'"));
  assert.match(noted()[1].what, /'length'/);
});

test('a log that cannot be written does not complain about itself', async () => {
  const { console, asked } = load({ log: true, broken: true });
  console.error('weather', 'failed');
  await settle(); await settle();
  assert.equal(asked.length, 2);
});

test('it can be turned on, read, copied, and deleted after asking', async () => {
  const { A, SUB, cfg, asked } = load({ size: 2048 });
  A.logpage(); await settle();
  assert.match(SUB.log(), /2 KB/);
  await A.switchlog();
  assert.equal(cfg.log, true);
  assert.deepEqual(asked.find(([command]) => command === 'switch_problem_log')[1], { on: true });
  A.askdeletelog();
  assert.match(SUB.log(), /data-do="deletelog"/);
  assert.ok(!asked.some(([command]) => command === 'delete_problem_log'));
  await A.deletelog();
  assert.ok(asked.some(([command]) => command === 'delete_problem_log'));
  assert.match(load().SUB.log(), /log\.empty/);
});
