const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readSource, loadScripts } = require('../load-scripts.js');

function load() {
  let css = '';
  const document = { head: { append: made => { css = made.textContent } }, createElement: () => ({}) };
  return { ...loadScripts(['agent-signs.js'], { document }, ['agentSign', 'AGENT_SIGNS', 'shineOf']), css };
}

test('every agent that can be followed has its own sign, with its colour', () => {
  const { agentSign, AGENT_SIGNS } = load(), looks = readSource('agent-signs.css');
  const followed = ['claude', ...JSON.parse(readSource('agent-follow.js').match(/const FILE_AGENTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'))];
  assert.deepEqual(Object.keys(AGENT_SIGNS).sort(), followed.sort());
  for (const agent of followed) {
    assert.match(agentSign(agent), new RegExp(`class="sign ${AGENT_SIGNS[agent]} of-${agent}"`));
    assert.match(looks, new RegExp(`\\.of-${agent}[,{]`));
  }
});

test('each path a sign asks for exists, and ends where it begins', () => {
  const { agentSign, AGENT_SIGNS, css } = load();
  for (const agent of Object.keys(AGENT_SIGNS)) for (const [, path] of agentSign(agent).matchAll(/--path:(\w+)/g)) {
    const [, frames] = css.match(new RegExp(`@keyframes ${path}\\{(.*)\\}$`, 'm')), at = share => frames.match(new RegExp(`(?:^|\\})${share}%\\{([^}]*)\\}`))[1].replace(/-0\.0/g, '0.0');
    assert.equal(at(0), at(100), path);
  }
});

test('the light through the words is only for the agents that have it', () => {
  const { shineOf } = load();
  assert.deepEqual(['claude', 'codex', 'copilot', 'grok', 'antigravity'].filter(shineOf), ['codex', 'copilot']);
});
