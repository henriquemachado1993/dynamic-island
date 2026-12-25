const { test } = require('node:test');
const assert = require('node:assert/strict');
const { basename } = require('node:path');
const { Script } = require('node:vm');
const { sourceFiles, sourceScripts, readSource } = require('../load-scripts.js');

const pages = sourceFiles.filter(file => file.endsWith('.html'));
const filesOf = page => [...readSource(page).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map(([, file]) => file);

test('every file a page asks for exists, and is asked for once', () => {
  assert.equal(pages.length, 3);
  for (const page of pages) {
    const asked = filesOf(page);
    assert.ok(asked.length > 1, page);
    assert.deepEqual(asked.filter(file => !sourceFiles.includes(file)), [], page);
    assert.equal(new Set(asked).size, asked.length, page);
  }
});

test('every script and style is in some page', () => {
  const asked = pages.flatMap(filesOf);
  assert.deepEqual(sourceFiles.filter(file => /\.(js|css)$/.test(file) && !asked.includes(file)), []);
});

test('no two scripts have the same name, and none is loose in src', () => {
  assert.equal(new Set(sourceScripts.map(file => basename(file))).size, sourceScripts.length);
  assert.deepEqual(sourceScripts.filter(file => !file.includes('/')), []);
});

test('the tables come before what adds to them, and boot.js is last', () => {
  const asked = filesOf('index.html').filter(file => file.endsWith('.js') && !file.startsWith('lang/'));
  assert.deepEqual(asked.slice(0, 2), ['core/i18n.js', 'core/app.js']);
  assert.equal(asked.at(-1), 'core/boot.js');
});

test('no name is declared by two scripts of a page, or the second would not load at all', () => {
  for (const page of pages) {
    const together = filesOf(page).filter(file => file.endsWith('.js')).map(readSource).join('\n;');
    assert.doesNotThrow(() => new Script(together), page);
  }
});

/* the actions a script adds, such as `name(id) {` right inside Object.assign(A, {...}) */
const actionsOf = file => [...readSource(file).replaceAll('\r\n', '\n').matchAll(/(?:const A = \{|Object\.assign\(A, \{)([\s\S]*?)\n\}\)?;/g)]
  .flatMap(([, inside]) => [...inside.matchAll(/(?:^|\n|, ) {0,2}(?:async )?([a-z_]+)\([^()]*\) \{/g)].map(([, name]) => name));

test('no action takes the name of another, unless it goes on with the one before', () => {
  const owners = {}, taken = [];
  for (const file of filesOf('index.html').filter(file => file.endsWith('.js'))) for (const name of new Set(actionsOf(file))) {
    if (owners[name] && !readSource(file).includes(`= A.${name};`)) taken.push(`${name}: ${owners[name]}, ${file}`);
    owners[name] = file;
  }
  assert.ok(Object.keys(owners).length > 200);
  assert.deepEqual(taken, []);
});
