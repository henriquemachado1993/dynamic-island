const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

test('a page of the settings opens at its top, whatever was scrolled before', () => {
  const pane = { scrollTop: 300 }, A = {}, S = { sub: '' };
  loadScripts(['settings.js'], { A, S, P: {}, H: {}, cfg: {}, view: { querySelector: () => pane } }, ['SUB']);
  A.sub('tabs');
  assert.deepEqual([pane.scrollTop, S.sub], [0, 'tabs']);
});
