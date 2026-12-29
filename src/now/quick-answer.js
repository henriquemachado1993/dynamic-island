/* The line that is typed, on the first tab or, with Rick on, in his own view: it answers sums and conversions while they are typed, and Enter copies the answer. An order
   typed there, such as a timer, belongs to command-line.js. */

const RATES_SITE = 'https://api.frankfurter.dev/v1/latest?base=EUR', RATES_KEPT_MS = 12 * 3600000, TRIES_AGAIN_MS = 60000;
/* what is still being typed is not wrong yet: only Enter asks why there is no answer */
let question = '', wantsAnswer = false;
/* { at, date, rates } with what one euro is worth. Everyone gets the same table, so it says nothing about the user. */
let rates = load('rates', null), ratesFailedAt = 0, askingRates = false;

async function askRates() {
  if (askingRates || Date.now() - ratesFailedAt < TRIES_AGAIN_MS) return;
  askingRates = true;
  try {
    const answer = await fetch(RATES_SITE);
    if (!answer.ok) throw Error(answer.status);
    const table = await answer.json();
    rates = { at: Date.now(), date: table.date, rates: { EUR: 1, ...table.rates } };
    store('rates', rates); ratesFailedAt = 0;
  } catch (reason) { console.error('rates', reason); ratesFailedAt = Date.now() }
  askingRates = false;
  showAnswer();
}
const decimalMark = () => (1.5).toLocaleString(locale())[1];
const ownCoin = () => locale() === 'pt-BR' ? 'BRL' : 'USD';
const plainNumber = (value, digits) => value.toLocaleString(locale(), { maximumFractionDigits: digits });
/* small results keep more digits, or they would show as zero */
const neatNumber = value => Math.abs(value) >= 1 || !value ? plainNumber(value, 4) : value.toLocaleString(locale(), { maximumSignificantDigits: 4 });
const money = (value, currency) => value.toLocaleString(locale(), { style: 'currency', currency });

/* { text, hint }: the answer as it is shown and copied */
function answerTo(text) {
  if (!text.trim()) return null;
  const read = readQuestion(text, { decimal: decimalMark(), coin: ownCoin() });
  if (!read) return wantsAnswer ? { text: '', hint: tr('answer.unknown') } : null;
  if (!read.coins) return { text: neatNumber(read.value) + (read.unit ? ' ' + read.unit : ''), hint: '' };
  const { amount, from, to } = read.coins;
  if (!rates || Date.now() - rates.at > RATES_KEPT_MS) askRates();
  // An older table is better than nothing, and it says its day.
  if (!rates) return { text: '', hint: tr(ratesFailedAt ? 'common.offline' : 'answer.asking') };
  const rate = rates.rates[to] / rates.rates[from];
  if (!rate) return { text: '', hint: tr('answer.unknown') };
  const day = dateText(new Date(rates.date + 'T12:00'), { day: '2-digit', month: '2-digit' });
  return { text: money(amount * rate, to), hint: tr('answer.rate', { from, rate: money(rate, to), day }) };
}
const answerBox = () => {
  const order = commandBox(question);
  if (order) return order;
  const answer = answerTo(question);
  if (!answer?.text && !wantsAnswer && !answer?.hint) return rickOffer(question);
  return `<div class="row answer"><span class="g">${answer.text ? `<b>${esc(answer.text)}</b>` : ''}${answer.hint ? `<small>${esc(answer.hint)}</small>` : ''}</span>${answer.text ? bt('copyanswer', 'copy', tr('answer.copy'), 'sm') : ''}</div>`;
};
/* `before` and `after` are what stands beside the field */
const askLine = (before = '', after = '', hint = tr(rickReady() ? 'rick.placeholder' : 'answer.placeholder')) => `<div class="ask-line"><div class="rick-line">${before}<input class="field" data-text="question" value="${esc(question)}" placeholder="${hint}" autocomplete="off" spellcheck="false" aria-label="${tr('answer.name')}">${after}</div><div class="answer-place" aria-live="polite">${answerBox()}</div></div>`;
/* while typing the page is not redrawn, so only the answer is */
function showAnswer() {
  const place = view?.querySelector('.answer-place');
  if (!place) return;
  place.innerHTML = answerBox();
  swapSendButton();
  fit(); edges();
}
/* what was typed went on its way: the page may be drawn just as it was before the typing, and would not change by itself */
function emptyAskLine() {
  question = '';
  const field = view?.querySelector('[data-text="question"]');
  if (field) { field.value = ''; field.blur() }
  showAnswer();
}
async function copyAnswer() {
  if (doTyped()) return;
  const answer = answerTo(question);
  if (!answer && giveToRick()) return;
  if (!answer?.text) { wantsAnswer = true; return showAnswer() }
  await invoke('copy_text', { text: answer.text });
  flash('copied', 1600, { text: answer.text });
}
document.addEventListener('input', e => { if (e.target.dataset.text === 'question') { question = e.target.value; wantsAnswer = false; showAnswer() } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.text === 'question') copyAnswer() });
A.copyanswer = () => { copyAnswer() };
const switchesWhenShown = TAB_SHOWN.now;
TAB_SHOWN.now = shown => { switchesWhenShown(shown); if (!shown) { question = ''; wantsAnswer = false } };
