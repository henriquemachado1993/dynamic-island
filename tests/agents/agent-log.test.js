const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const load = () => loadScripts(['agent-log.js'], { base: path => path.split(/[\\/]/).pop() }, ['takeNews', 'changedFiles', 'changedPlan', 'agentSessions']);
const news = (entries, first = false) => ({ agent: 'codex', session: 's', entries, first });
const step = call => ({ kind: 'step', call, tool: 'Edit', title: '', detail: 'a.js' });
const done = (call, added, ok = true) => ({ kind: 'done', call, ok, output: '', files: [{ path: 'a.js', added, removed: 1, lines: ['+x'] }] });
const plain = value => JSON.parse(JSON.stringify(value));

test('an end is news only when it is seen happening', () => {
  const { takeNews } = load();
  assert.equal(takeNews(news([{ kind: 'working', on: true }, { kind: 'working', on: false }], true)), false);
  assert.equal(takeNews(news([{ kind: 'working', on: true }])), false);
  assert.equal(takeNews(news([{ kind: 'working', on: false }])), true);
  assert.equal(takeNews(news([{ kind: 'working', on: false }])), false);
});

test('changes to a file add up, and start over with the next request', () => {
  const { takeNews, changedFiles, agentSessions } = load();
  takeNews(news([{ kind: 'user', text: 'x' }, step('1'), done('1', 2), step('2'), done('2', 3)]));
  assert.deepEqual(plain(changedFiles(agentSessions.get('s'))), [{ path: 'a.js', added: 5, removed: 2, lines: ['+x', '...', '+x'] }]);
  takeNews(news([{ kind: 'user', text: 'y' }]));
  assert.equal(changedFiles(agentSessions.get('s')).length, 0);
});

test('a step tells how it went, and none is left running at the end', () => {
  const { takeNews, agentSessions } = load();
  takeNews(news([step('1'), done('1', 1, false), step('2')]));
  const states = () => plain(agentSessions.get('s').log.map(entry => entry.state));
  assert.deepEqual(states(), ['fail', 'run']);
  takeNews(news([{ kind: 'working', on: false }]));
  assert.deepEqual(states(), ['fail', 'ok']);
});

test('a plan moves forward', () => {
  const { changedPlan } = load();
  const plan = changedPlan([], { items: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }, { content: 'c', status: 'pending' }] });
  const states = plan => plain(plan.map(item => item.status));
  assert.deepEqual(states(changedPlan(plan, { advance: true })), ['completed', 'in_progress', 'pending']);
  assert.deepEqual(states(changedPlan(plan, { done: [1, 2], start: 3 })), ['completed', 'completed', 'in_progress']);
});

test('a message written in pieces is one message, until something else happens', () => {
  const { takeNews, agentSessions } = load(), more = text => ({ kind: 'say_more', text });
  takeNews(news([more('\n'), more('Looking '), more('at the cart.')]));
  takeNews(news([more(' Found it.'), step('1'), more('Fixed.')]));
  assert.deepEqual([...[...agentSessions.values()][0].log.filter(entry => entry.kind === 'say').map(entry => entry.text)], ['Looking at the cart. Found it.', 'Fixed.']);
});
