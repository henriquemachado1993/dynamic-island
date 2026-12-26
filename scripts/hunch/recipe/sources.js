/* What the recipes are made from, downloaded once to a folder: the two models exactly as `src-tauri/src/rick/hunch/mod.rs`
   pins them, the most used words of each language and the form of an ONNX file. */

const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

const E5 = 'https://huggingface.co/Xenova/multilingual-e5-base/resolve/1ec9243030a27d1a115d5c340572074c125b58b2/', GEMMA = 'https://huggingface.co/onnx-community/embeddinggemma-300m-ONNX/resolve/5090578d9565bb06545b4552f76e6bc2c93e4a66/';
/* the 50 thousand most used words in subtitles, by hermitdave (CC BY-SA 4.0): only which words they are is used */
const WORDS = 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/';
const SOURCES = {
  'e5/tokenizer.json': E5 + 'tokenizer.json', 'e5/tokenizer_config.json': E5 + 'tokenizer_config.json', 'e5/model_quantized.onnx': E5 + 'onnx/model_quantized.onnx',
  'gemma/tokenizer.json': GEMMA + 'tokenizer.json', 'gemma/tokenizer_config.json': GEMMA + 'tokenizer_config.json', 'gemma/model_q4.onnx': GEMMA + 'onnx/model_q4.onnx',
  'pt.txt': WORDS + 'pt_br/pt_br_50k.txt', 'en.txt': WORDS + 'en/en_50k.txt', 'onnx.proto': 'https://raw.githubusercontent.com/onnx/onnx/main/onnx/onnx.proto'
};
async function fetchSources(folder) {
  await Promise.all(Object.entries(SOURCES).filter(([name]) => !existsSync(join(folder, name))).map(async ([name, address]) => {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), Buffer.from(await answer.arrayBuffer()));
  }));
  return { bytes: name => readFileSync(join(folder, name)), json: name => JSON.parse(readFileSync(join(folder, name))), words: ['pt', 'en'].flatMap(language => readFileSync(join(folder, language + '.txt'), 'utf8').split('\n').map(line => line.split(' ')[0]).filter(Boolean)) };
}
module.exports = { fetchSources };
