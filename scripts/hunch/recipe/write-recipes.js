/* Writes e5.cut and gemma.cut, the recipes the island cuts each model with. Only needed when the original model changes, or
   the words that stay: `npm install --ignore-scripts` in this folder, and `node write-recipes.js <folder for what is
   downloaded>`. Then the seals of what the cut makes, in `src-tauri/src/rick/hunch/mod.rs`, have to be written again, and
   `teach.js` run for both. With --compare nothing is written: it says whether the recipes are still the same. */

const { readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const protobuf = require('protobufjs');
const { fetchSources } = require('./sources.js');
const { keptOfE5, keptOfGemma } = require('./kept-pieces.js');
const { stretch, rows, stepsFor, stepsAfter, recipeOf } = require('./recipe-file.js');

const [folder, option] = process.argv.slice(2), RECIPES = join(__dirname, '../../../src-tauri/src/rick/hunch');
const PROMPT = 'task: classification | query: ';
/* the tables with a row for each piece of a word: how many letters a row has, and where the table is in the file of numbers */
const E5_ROW = 768, GEMMA_PIECES = 262144, GEMMA_SIZE = 768, GEMMA_ROW = 384, GEMMA_SCALES = { at: 100663296, row: 96, count: 24, ends: 125829120 }, GEMMA_NUMBERS = 196725760;

/* the table is inside the file, so what comes before it, the table and what comes after are written apart */
function e5Recipe(Model, original, kept) {
  const pieces = 250002, model = Model.decode(original), table = model.graph.initializer.find(({ dims }) => Number(dims[0]) === pieces), at = table.raw_data.byteOffset - original.byteOffset, whole = table.raw_data, each = whole.length / pieces;
  const less = Buffer.alloc(each * kept.length);
  kept.forEach((id, i) => Buffer.from(whole.buffer, whole.byteOffset + id * each, each).copy(less, i * each));
  table.raw_data = less; table.dims = [kept.length, table.dims[1]];
  const made = Buffer.from(Model.encode(model).finish()), start = made.indexOf(less.subarray(0, 4096));
  return recipeOf(kept, [{ name: 'model.onnx', from: 'model_quantized.onnx', steps: [...stepsFor(original, at, made.subarray(0, start)), rows(at, E5_ROW), ...stepsAfter(original, at + whole.length, made.subarray(start + less.length))] }]);
}
/* the numbers are in a file of their own, and the model only says where each table is in it */
function gemmaRecipe(Model, original, kept) {
  const model = Model.decode(original), gone = (GEMMA_PIECES - kept.length) * (GEMMA_ROW + GEMMA_SCALES.row);
  for (const table of model.graph.initializer) {
    const of = key => table.external_data?.find(entry => entry.key === key), offset = of('offset');
    if (!offset) continue;
    if (+offset.value === 0) { table.dims = [kept.length, GEMMA_SIZE]; of('length').value = String(kept.length * GEMMA_ROW) }
    else if (+offset.value === GEMMA_SCALES.at) { table.dims = [kept.length, GEMMA_SCALES.count]; offset.value = String(kept.length * GEMMA_ROW); of('length').value = String(kept.length * GEMMA_SCALES.row) }
    else offset.value = String(+offset.value - gone);
  }
  const made = Buffer.from(Model.encode(model).finish());
  return recipeOf(kept, [{ name: 'model.onnx', from: 'model_q4.onnx', steps: stepsFor(original, original.length, made) }, { name: 'model_q4.onnx_data', from: 'model_q4.onnx_data', steps: [rows(0, GEMMA_ROW), rows(GEMMA_SCALES.at, GEMMA_SCALES.row), stretch(GEMMA_SCALES.ends, GEMMA_NUMBERS - GEMMA_SCALES.ends)] }]);
}
async function main() {
  const { bytes, json, words } = await fetchSources(folder), { AutoTokenizer, env } = await import('@huggingface/transformers');
  env.localModelPath = pathToFileURL(resolve(folder)).pathname.slice(1) + '/'; env.allowRemoteModels = false;
  const encoderOf = async id => { const tokenizer = await AutoTokenizer.from_pretrained(id); return text => tokenizer.encode(text, { add_special_tokens: false }) };
  const Model = protobuf.parse(bytes('onnx.proto').toString(), { keepCase: true }).root.lookupType('onnx.ModelProto');
  const recipes = {
    e5: e5Recipe(Model, bytes('e5/model_quantized.onnx'), keptOfE5(json('e5/tokenizer.json'), await encoderOf('e5'), words)),
    gemma: gemmaRecipe(Model, bytes('gemma/model_q4.onnx'), keptOfGemma(json('gemma/tokenizer.json'), await encoderOf('gemma'), words, PROMPT))
  };
  for (const [id, recipe] of Object.entries(recipes)) {
    const file = join(RECIPES, id + '.cut');
    if (option === '--compare') console.log(id, recipe.equals(readFileSync(file)) ? 'is the same' : `is different: ${recipe.length} letters`); else writeFileSync(file, recipe);
  }
}
main();
