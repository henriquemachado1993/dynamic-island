/* The interface's scripts share one global scope, so tests run them together in one. */
const { readFileSync, readdirSync } = require('node:fs');
const { basename, join } = require('node:path');
const vm = require('node:vm');

const SOURCE = join(__dirname, '..', 'src');
/* every file of the interface, by its path from src */
const sourceFiles = readdirSync(SOURCE, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name).slice(SOURCE.length + 1).replaceAll('\\', '/'));
const sourceScripts = sourceFiles.filter(file => file.endsWith('.js'));

/* A file is asked for by its name alone, so moving it to another folder changes no test. */
function findSource(name) {
  const found = sourceFiles.filter(file => file === name || basename(file) === name);
  if (found.length !== 1) throw new Error(`${name}: ${found.length} files in src`);
  return found[0];
}
const readSource = name => readFileSync(join(SOURCE, findSource(name)), 'utf8');

/* `known` are the globals the scripts expect; `wanted` are the names to bring back */
function loadScripts(files, known, wanted) {
  const code = files.map(readSource).join('\n') + `\n;({ ${wanted.join(', ')} })`;
  return vm.runInNewContext(code, { console, Intl, ...known });
}
/* what the user writes, kept only while the test runs */
function fakeCollection() {
  const kept = new Map(); let last = 0;
  return { all: () => [...kept.values()], find: id => kept.get(id), put(record) { kept.set(record.id, record); return record }, add(record) { return this.put({ id: 'n' + ++last, ...record }) }, remove: id => { kept.delete(id) } };
}
module.exports = { fakeCollection, sourceFiles, sourceScripts, readSource, loadScripts };
