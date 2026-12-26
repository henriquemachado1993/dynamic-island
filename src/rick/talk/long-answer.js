/* The part of an answer that is read on the screen and not heard: lines of a name and a value, and a text. What he says
   is only the conclusion, and he reads the rest aloud when asked to. */

const hasMore = told => !!told?.more && (!!told.more.show || told.more.rows.length > 0);

/* "R$ 1.250,40" and "$1,250.40" are { amount: 1250.4, unit: 'R$' }, and null when it is not one number */
function amountIn(value) {
  const found = value.match(/-?\d[\d.,]*/g);
  if (found?.length !== 1) return null;
  const digits = found[0].replace(/[.,]+$/, ''), at = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  // Three digits after the only kind of mark are thousands: 1.250 is not one and a bit.
  const isDecimal = at > 0 && (digits.length - at - 1 !== 3 || (digits.includes('.') && digits.includes(',')));
  const [whole, part] = isDecimal ? [digits.slice(0, at), digits.slice(at + 1)] : [digits, ''];
  return { amount: +`${whole.replace(/[.,]/g, '')}.${part || 0}`, unit: value.replace(found[0], '').trim() };
}
/* Bars only for what can be compared: three or more amounts of one kind. A last line that adds up the others has none, and
   where an amount is two of the others together, as income is spending and what is left, they are not parts of one thing. */
const FEWEST_BARS = 3, NEARLY_EQUAL = 0.02;
const isMixed = amounts => amounts.some((whole, i) => whole > 0 && amounts.some((one, j) => one > 0 && amounts.some((other, k) => other > 0 && j < k && i !== j && i !== k && Math.abs(one + other - whole) < NEARLY_EQUAL)));
function sharesOf(rows) {
  const read = rows.map(({ value }) => amountIn(value)), last = read.at(-1), before = read.slice(0, -1);
  if (!last || read.some(one => !one || one.amount < 0 || one.unit !== last.unit)) return { shares: [], hasTotal: false };
  const hasTotal = before.length > 1 && Math.abs(before.reduce((sum, { amount }) => sum + amount, 0) - last.amount) < NEARLY_EQUAL;
  const parts = hasTotal ? before : read, most = Math.max(...parts.map(({ amount }) => amount));
  return { shares: parts.length >= FEWEST_BARS && most > 0 && !isMixed(parts.map(({ amount }) => amount)) ? parts.map(({ amount }) => amount / most) : [], hasTotal };
}
function toldRows(rows) {
  const { shares, hasTotal } = sharesOf(rows);
  return `<div class="card told-rows">${rows.map(({ name, value }, at) => `<div class="told-row${hasTotal && at === rows.length - 1 ? ' total' : ''}"><span>${esc(name)}</span><b>${esc(value)}</b>${shares[at] == null ? '' : `<i style="width:${Math.max(1, Math.round(shares[at] * 100))}%"></i>`}</div>`).join('')}</div>`;
}

/* ---------- reading it aloud ---------- */
/* the answer being read now, or null */
let readingOf = null;
const LONGEST_BREATH = 500;
/* in pieces: each one begins at once, and one that is stopped leaves the others unsaid */
function breathsOf({ rows, show }) {
  const sentences = [...rows.map(({ name, value }) => [name, value].filter(Boolean).join(': ') + '.'), ...show.split(/(?<=[.!?…])\s+|\n+/)].map(text => text.trim()).filter(Boolean), breaths = [''];
  for (const sentence of sentences) if (breaths.at(-1).length + sentence.length > LONGEST_BREATH) breaths.push(sentence); else breaths.push(`${breaths.pop()} ${sentence}`.trim());
  return breaths.filter(Boolean);
}
const mayRead = told => hasMore(told) && maySpeak(languageOfAnswer(told));
async function readMore() {
  const { told } = rickTalk, reading = readingOf = { told };
  draw();
  for (const breath of breathsOf(told.more)) { if (readingOf !== reading || !rickEars) break; await sayAloud(breath, true, languageOfAnswer(told)) }
  if (readingOf === reading) readingOf = null;
  draw();
}
const ASKS_TO_READ = new Set(['le tudo', 'leia tudo', 'ler tudo', 'le o resto', 'leia o resto', 'le para mim', 'le pra mim', 'pode ler', 'pode ler tudo', 'read it all', 'read everything', 'read the rest', 'read it to me', 'read it']);
const asksToRead = text => hasMore(rickTalk?.told) && ASKS_TO_READ.has(spokenWords(text).join(' '));
Object.assign(A, { rickread() { if (readingOf) cutRick(); else if (mayRead(rickTalk?.told)) readMore() } });

const readButton = told => mayRead(told) ? `<button class="p fix" data-do="rickread">${tr(readingOf ? 'rick.read_stop' : 'rick.read_all')}</button>` : '';
const moreOf = told => hasMore(told) ? `<div class="pane told-more">${told.more.rows.length ? toldRows(told.more.rows) : ''}${told.more.show ? `<div class="told-text">${esc(told.more.show)}</div>` : ''}</div>${readButton(told)}` : '';
