/* Teaches the quick requests again after a change in examples.js, measures them with proof.js and writes what they learned:
   `node scripts/hunch/teach.js gemma`, and the same with e5. The model has to be downloaded in the island first
   (Settings, Rick, AI), or be in the folder told in ISLAND_HUNCH_MODELS. With --measure nothing is written. */

const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { unit, learn, guess, isSure, lineOf, guessedByOthers, SCALE } = require('./learning.js');
const { loadScripts } = require('../../tests/load-scripts.js');

const ROOT = join(__dirname, '../..'), [id, option] = process.argv.slice(2), MODELS = process.env.ISLAND_HUNCH_MODELS ?? join(process.env.LOCALAPPDATA, 'dev.ilha.app/hunch');
const plain = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const rowsOf = table => Object.entries(table).flatMap(([intent, texts]) => texts.map(text => ({ text, intent })));

/* An example that is nearly a phrase of the proof would make the measure a lie. */
const NEARLY = 0.75;
function withoutTheProof(examples, proof) {
  const sets = proof.map(({ text }) => new Set(plain(text).split(' ')));
  return examples.filter(({ text }) => { const words = new Set(plain(text).split(' ')); return !sets.some(other => { const both = [...words].filter(word => other.has(word)).length; return both / (words.size + other.size - both) >= NEARLY }) });
}
/* as the island sees them, by the same code */
function meaningsOf(texts) {
  const folder = mkdtempSync(join(tmpdir(), 'island-teach-')), given = join(folder, 'texts.json'), made = join(folder, 'meanings');
  try {
    writeFileSync(given, JSON.stringify(texts));
    execFileSync('cargo', ['test', 'real_meanings', '--', '--ignored'], { cwd: join(ROOT, 'src-tauri'), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ISLAND_HUNCH: id, ISLAND_HUNCH_FOLDER: join(MODELS, id), ISLAND_TEXTS: given, ISLAND_MEANINGS: made } });
    const bytes = readFileSync(made), numbers = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), size = numbers.length / texts.length;
    return texts.map((_, i) => unit(numbers.slice(i * size, (i + 1) * size)));
  } finally { rmSync(folder, { recursive: true, force: true }) }
}
/* the doubts of the page count too, because they are part of what the user gets */
const { isDoubtful, plainSentence } = loadScripts(['quick-math.js', 'hunch-reader.js'], { A: {}, P: {}, V: {}, S: {}, cfg: {}, load: (_, usual) => usual, store() {}, document: { addEventListener() {} } }, ['isDoubtful', 'plainSentence']);

const proof = rowsOf(require('./proof.js')), examples = withoutTheProof(rowsOf(require('./examples.js')), proof), meanings = meaningsOf([...examples, ...proof].map(({ text }) => text));
examples.forEach((row, i) => row.meaning = meanings[i]); proof.forEach((row, i) => row.meaning = meanings[examples.length + i]);
const names = [...new Set(examples.map(({ intent }) => intent))], weights = learn(examples, names), line = lineOf(guessedByOthers(examples, names));

const told = proof.map(({ text, intent, meaning }) => { const one = guess(weights, names, meaning); return { text, intent, took: isSure(one, line) && !isDoubtful(one.intent, plainSentence(text)) ? one.intent : 'ai' } });
const taken = told.filter(({ took }) => took !== 'ai'), wrong = taken.filter(({ took, intent }) => took !== intent);
console.log(`${id}: ${examples.length} examples, sure from ${line.score} and ${line.margin}. Of ${proof.filter(({ intent }) => intent !== 'ai').length} simple requests it takes ${taken.length - wrong.length} right, and ${wrong.length} wrong of all ${proof.length}.`);
wrong.forEach(({ text, took, intent }) => console.log(`  "${text}": ${took}, and it was ${intent}`));
if (option !== '--measure') {
  const size = meanings[0].length, shape = JSON.stringify({ names, size, scale: SCALE, ...line }), numbers = Float32Array.from(weights.flatMap(row => [...row]));
  writeFileSync(join(ROOT, `src-tauri/src/rick/hunch/${id}.head`), Buffer.concat([Buffer.from(shape + '\n'), Buffer.from(numbers.buffer)]));
}
