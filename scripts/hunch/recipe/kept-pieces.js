/* Which pieces of words each model keeps: the ones Portuguese and English are written with, and every letter, digit and
   mark alone, so that any other word can still be spelled. */

const FIRST_ONES = [0, 1, 2, 3], ALONE = /^▁?[\x20-\x7e\u00a0-\u00ff“”‘’–—…€]$/, BYTE = /^<0x[0-9A-F]{2}>$/;
const capital = word => word[0].toUpperCase() + word.slice(1);
const isAlone = piece => ALONE.test(piece) || piece === '▁';
const inOrder = kept => [...kept].sort((a, b) => a - b);

/* `encode` gives the numbers of a text. The words are in a list, and the number of each is its place in it. */
function keptOfE5(tokenizer, encode, words) {
  const kept = new Set([...FIRST_ONES, ...tokenizer.added_tokens.map(({ id }) => id)]);
  for (const word of words) for (const form of [word, capital(word)]) encode(form).forEach(id => kept.add(id));
  tokenizer.model.vocab.forEach(([piece], id) => { if (isAlone(piece)) kept.add(id) });
  return inOrder(kept);
}
/* Here a word is put together from smaller pieces, two at a time, and all it goes through has to stay. */
function keptOfGemma(tokenizer, encode, words, prompt) {
  const ids = new Map(Object.entries(tokenizer.model.vocab)), pieces = new Map([...ids].map(([piece, id]) => [id, piece])), pairOf = (one, other) => one + '\u0000' + other;
  const ranks = new Map(tokenizer.model.merges.map(([one, other], rank) => [pairOf(one, other), rank])), whole = new Set(), kept = new Set(FIRST_ONES);
  for (const word of words) for (const form of [word, capital(word)]) for (const around of [form + ' ', ' ' + form, ` ${form} `, form]) encode(around).forEach(id => whole.add(pieces.get(id)));
  encode(prompt).forEach(id => whole.add(pieces.get(id)));
  for (const [piece, id] of ids) if (BYTE.test(piece) || isAlone(piece)) kept.add(id);
  const keep = piece => { if (ids.has(piece)) kept.add(ids.get(piece)) };
  for (const piece of whole) {
    if (piece == null) continue;
    const parts = [...piece];
    parts.forEach(keep);
    for (;;) {
      let at = -1, best = Infinity;
      for (let i = 0; i + 1 < parts.length; i++) { const rank = ranks.get(pairOf(parts[i], parts[i + 1])); if (rank < best) { best = rank; at = i } }
      if (at < 0) break;
      parts.splice(at, 2, parts[at] + parts[at + 1]); keep(parts[at]);
    }
    keep(piece);
  }
  return inOrder(kept);
}
module.exports = { keptOfE5, keptOfGemma };
