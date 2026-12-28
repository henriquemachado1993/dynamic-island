/* Tauri refuses a whole call when one name is missing, and only a log tells: the page writes `mayLeave` for `may_leave`. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { sourceScripts, readSource } = require('../load-scripts.js');

const RUST = join(__dirname, '../../src-tauri/src');
const rust = readdirSync(RUST, { recursive: true }).filter(file => file.endsWith('.rs')).map(file => readFileSync(join(RUST, file), 'utf8')).join('\n');
/* the pieces of a list, leaving whole what is inside brackets or quotes */
function pieces(text) {
  const all = ['']; let depth = 0, quote = '';
  for (const [at, letter] of [...text].entries()) {
    if (quote) { if (letter === quote && text[at - 1] !== '\\') quote = '' }
    else if ('\'"`'.includes(letter)) quote = letter;
    else if ('([{<'.includes(letter)) depth++;
    else if (')]}'.includes(letter) || (letter === '>' && text[at - 1] !== '=')) { if (!depth--) break }
    else if (letter === ',' && !depth) { all.push(''); continue }
    all[all.length - 1] += letter;
  }
  return all.map(piece => piece.trim()).filter(Boolean);
}
const camel = name => name.replace(/_(\w)/g, (_, letter) => letter.toUpperCase());
const GIVEN_BY_TAURI = /^(?:tauri::)?(?:AppHandle|State|WebviewWindow|Window|Webview)\b/;
function takenBy(command) {
  const found = rust.match(new RegExp(`#\\[tauri::command[^\\]]*\\]\\s*(?:#\\[[^\\]]*\\]\\s*)*pub (?:async )?fn ${command}(?:<[^>]*>)?\\(`));
  if (!found) return null;
  return pieces(rust.slice(found.index + found[0].length)).map(one => one.split(/:(?!:)\s*/)).filter(([, type]) => !GIVEN_BY_TAURI.test(type)).map(([name, type]) => ({ name: camel(name.replace(/^mut /, '')), isNeeded: !type.startsWith('Option<') }));
}

test('the page calls each command with the names Tauri expects', () => {
  let looked = 0;
  for (const file of sourceScripts) {
    const text = readSource(file);
    for (const found of text.matchAll(/\binvoke\('(\w+)'(?:, \{)?/g)) {
      const taken = takenBy(found[1]);
      if (!taken) continue;
      const given = found[0].endsWith('{') ? pieces(text.slice(found.index + found[0].length)) : [], names = given.map(one => one.split(/[:\s(]/)[0]);
      // Given as a variable, or with more spread in it, what is inside is not seen here.
      if (given.some(one => one.startsWith('...')) || (!found[0].endsWith('{') && text[found.index + found[0].length] === ',')) continue;
      looked++;
      for (const name of names) assert.ok(taken.some(one => one.name === name), `${file}: ${found[1]} does not take ${name}`);
      for (const { name, isNeeded } of taken) assert.ok(!isNeeded || names.includes(name), `${file}: ${found[1]} needs ${name}`);
    }
  }
  assert.ok(looked > 50, `only ${looked} calls were read`);
});
