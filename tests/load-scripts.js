/* The interface's scripts share one global scope, so tests run them together in one. */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const SOURCE = join(__dirname, '..', 'src');
const readSource = file => readFileSync(join(SOURCE, file), 'utf8');

/* `known` are the globals the scripts expect; `wanted` are the names to bring back */
function loadScripts(files, known, wanted) {
  const code = files.map(readSource).join('\n') + `\n;({ ${wanted.join(', ')} })`;
  return vm.runInNewContext(code, { console, Intl, ...known });
}
module.exports = { SOURCE, readSource, loadScripts };
