/* How a recipe is written, as `src-tauri/src/rick/hunch/cut.rs` reads it: which pieces of words stay and, for each file, the
   steps that make it out of the original. A step is letters of its own (0), a stretch of the original (1), or the rows of
   the pieces that stay, from a table of the original (2). */

const OWN = 0, STRETCH = 1, ROWS = 2;
function varint(number) {
  const bytes = [];
  do { const low = number % 128; number = Math.floor(number / 128); bytes.push(number ? low | 128 : low) } while (number);
  return Buffer.from(bytes);
}
const stretch = (from, length) => Buffer.concat([varint(STRETCH), varint(from), varint(length)]);
const rows = (from, each) => Buffer.concat([varint(ROWS), varint(from), varint(each)]);
const own = bytes => Buffer.concat([varint(OWN), varint(bytes.length), Buffer.from(bytes)]);

const SEED = 24, SHORTEST = 8, LONG_SEED = 32, LONG_SHORTEST = 16;
function sameFrom(original, from, to, made, at) { let length = 0; while (at + length < made.length && from + length < to && original[from + length] === made[at + length]) length++; return length }
/* what `made` has of the start of the original, up to `to`, in as few steps as it takes */
function stepsFor(original, to, made) {
  const seen = new Map(), steps = [];
  for (let i = 0; i + SEED <= to; i++) { const key = original.toString('latin1', i, i + SEED); if (!seen.has(key)) seen.set(key, i) }
  let letters = [], at = 0, next = 0;
  const flush = () => { if (letters.length) steps.push(own(letters)); letters = [] };
  while (at < made.length) {
    const known = at + SEED <= made.length ? seen.get(made.toString('latin1', at, at + SEED)) : undefined;
    let best = -1, length = 0;
    for (const from of known === undefined ? [next] : [next, known]) { const same = sameFrom(original, from, to, made, at); if (same > length) { length = same; best = from } }
    if (length >= SHORTEST) { flush(); steps.push(stretch(best, length)); at += length; next = best + length } else { letters.push(made[at++]); next++ }
  }
  flush();
  return steps;
}
/* the same for what comes after the table, which is as big as the file: long stretches from where the original is */
function stepsAfter(original, from, made) {
  const steps = [];
  let at = 0;
  while (at < made.length) {
    const same = sameFrom(original, from, original.length, made, at);
    if (same >= LONG_SHORTEST) { steps.push(stretch(from, same)); at += same; from += same; continue }
    const found = original.indexOf(made.subarray(at, at + LONG_SEED));
    if (found >= 0) from = found; else { steps.push(own(made.subarray(at, at + 1))); at++; from++ }
  }
  return steps;
}
/* files: [{ name, from, steps }] */
function recipeOf(kept, files) {
  let last = 0;
  const gaps = Buffer.concat(kept.map(id => { const gap = varint(id - last); last = id; return gap })), bodies = files.map(({ steps }) => Buffer.concat(steps));
  // `kept` is how long the list of pieces is, and not how many they are.
  const head = JSON.stringify({ kept: gaps.length, makes: files.map(({ name, from }, i) => ({ name, from, bytes: bodies[i].length })) });
  return Buffer.concat([Buffer.from(head + '\n'), gaps, ...bodies]);
}
module.exports = { stretch, rows, stepsFor, stepsAfter, recipeOf };
