const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const esc = text => String(text).replace(/[&<>"']/g, sign => `&#${sign.charCodeAt()};`);
const { markdown } = loadScripts(['markdown.js'], { esc }, ['markdown']);

test('nothing written by an agent becomes a tag of its own', () => {
  for (const text of ['<img src=x onerror=alert(1)>', '`<script>`', '```\n</pre><script>x</script>\n```', '[a"onclick="x](javascript:alert(1))', '| <b> |\n|---|\n| <i onclick=x> |', '```"><script>\nx\n```']) {
    const tags = markdown(text).match(/<[^>]*>/g) ?? [];
    for (const tag of tags) assert.match(tag, /^<\/?(p|pre|code|br|div|table|tr|td|th|span)( (class|title)="[^"<>]*")*>$/, `${text} -> ${tag}`);
  }
});

test('text, code and headings', () => {
  assert.equal(markdown('## Title\nsome **bold** and `a*b*c`'), '<h2>Title</h2><p>some <strong>bold</strong> and <code>a*b*c</code></p>');
  assert.equal(markdown('```js\nif (a) {\n\n}\n```\nafter'), '<pre class="code" title="js">if (a) {\n\n}</pre><p>after</p>');
  assert.equal(markdown('snake_case_name and 2 * 3 * 4'), '<p>snake_case_name and 2 * 3 * 4</p>');
});

test('lists nest, count and end', () => {
  assert.equal(markdown('- a\n  - b\n- c\n\nend'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><p>end</p>');
  assert.equal(markdown('3. x\n4. y'), '<ol start="3"><li>x</li><li>y</li></ol>');
  assert.equal(markdown('1. x\n   ```\n   code\n   ```\n2. y'), '<ol start="1"><li>x<pre class="code">code</pre></li><li>y</li></ol>');
});

test('tables and quotes', () => {
  assert.equal(markdown('| a | b |\n|---|:-:|\n| 1 | `x` |'), '<div class="table"><table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td><code>x</code></td></tr></table></div>');
  assert.equal(markdown('> hi\n> - x'), '<blockquote><p>hi</p><ul><li>x</li></ul></blockquote>');
});

test('unfinished text, as it is while being written, does not get stuck', () => {
  for (const text of ['```js\nhalf', '- ', '|', '| a |\n|--', '**half', '>', '1.', '- a\n\n  ']) assert.equal(typeof markdown(text), 'string');
});

test('links never closed do not hold the island', () => {
  const started = performance.now();
  markdown('![a]('.repeat(2400));
  assert.ok(performance.now() - started < 3000);
  assert.match(markdown('[site](https://a.com "its title")'), /title="https:\/\/a\.com">site</);
});
