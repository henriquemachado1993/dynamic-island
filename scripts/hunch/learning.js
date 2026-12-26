/* The arithmetic of the quick requests: from the meaning of each text, as numbers, to a line between the intents. */

const SCALE = 12, STEPS = 120, PACE = 0.5, MOMENTUM = 0.9, SHRINKS = 2e-4, IGNORED = 1e-4;
/* of the examples, how many may be taken for another intent while it says that it is sure */
const MOST_WRONG = 0.02, LINES_TRIED = 40;

function unit(meaning) { const length = Math.hypot(...meaning) || 1; return meaning.map(value => value / length) }
function chancesOf(weights, meaning) {
  const size = meaning.length, strengths = weights.map(row => { let sum = row[size]; for (let i = 0; i < size; i++) sum += row[i] * meaning[i] * SCALE; return sum });
  const most = Math.max(...strengths), shares = strengths.map(strength => Math.exp(strength - most)), all = shares.reduce((sum, share) => sum + share);
  return shares.map(share => share / all);
}
/* rows: [{ meaning, intent }]. Returns, for each name, one weight for each number and one more to begin with. */
function learn(rows, names) {
  const size = rows[0].meaning.length, empty = () => names.map(() => new Float32Array(size + 1)), weights = empty(), speeds = empty();
  for (let step = 0; step < STEPS; step++) {
    const slopes = empty();
    for (const { meaning, intent } of rows) chancesOf(weights, meaning).forEach((chance, at) => {
      const off = chance - (names[at] === intent);
      if (Math.abs(off) < IGNORED) return;
      for (let i = 0; i < size; i++) slopes[at][i] += off * meaning[i] * SCALE;
      slopes[at][size] += off;
    });
    weights.forEach((row, at) => row.forEach((weight, i) => {
      speeds[at][i] = MOMENTUM * speeds[at][i] - PACE * (slopes[at][i] / rows.length + (i < size ? SHRINKS * weight : 0));
      row[i] += speeds[at][i];
    }));
  }
  return weights;
}
function guess(weights, names, meaning) {
  const [[score, first], [second]] = chancesOf(weights, meaning).map((chance, at) => [chance, at]).sort(([one], [other]) => other - one);
  return { intent: names[first], score, margin: score - second };
}
const isSure = ({ intent, score, margin }, line) => intent !== 'ai' && score >= line.score && margin >= line.margin;
/* The line is drawn with the examples alone, each one guessed by who did not learn from it. */
function lineOf(guesses) {
  const steps = name => { const values = guesses.map(one => one[name]).sort((a, b) => a - b); return [...new Set(Array.from({ length: LINES_TRIED }, (_, i) => values[Math.floor(i / LINES_TRIED * values.length)]))] };
  let best = { right: -1 };
  for (const score of steps('score')) for (const margin of steps('margin')) {
    const sure = guesses.filter(one => isSure(one, { score, margin })), right = sure.filter(({ intent, truth }) => intent === truth).length;
    if ((sure.length - right) / guesses.length <= MOST_WRONG && right > best.right) best = { right, score, margin };
  }
  return { score: +best.score.toFixed(4), margin: +best.margin.toFixed(4) };
}
const PARTS = 4;
function guessedByOthers(rows, names) {
  return Array.from({ length: PARTS }, (_, part) => {
    const weights = learn(rows.filter((_, i) => i % PARTS !== part), names);
    return rows.filter((_, i) => i % PARTS === part).map(({ meaning, intent }) => ({ ...guess(weights, names, meaning), truth: intent }));
  }).flat();
}
module.exports = { unit, learn, guess, isSure, lineOf, guessedByOthers, SCALE };
