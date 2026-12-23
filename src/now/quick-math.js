/* What a line like "15% de 340", "20 usd em reais" or "5 km to miles" is worth. Only text goes in and out here: the
   exchange rates are given by who asks. */

/* "1.250,5" or "1,250.5", by the user's language; alone, a mark followed by three digits separates thousands */
function readNumber(text, decimal) {
  const thousands = decimal === ',' ? '.' : ',', marks = [...text].filter(c => c === '.' || c === ',');
  if (marks.length === 1) {
    const [mark] = marks, isGroup = mark === thousands && /^[1-9]\d{0,2}[.,]\d{3}$/.test(text);
    return Number(isGroup ? text.replace(mark, '') : text.replace(mark, '.'));
  }
  return Number(text.replaceAll(thousands, '').replace(decimal, '.'));
}

/* ---------- sums ---------- */
const PIECES = /\s*(\d[\d.,]*|[-+*/^()%])/y;
function cutPieces(text, decimal) {
  const pieces = [];
  PIECES.lastIndex = 0;
  const line = text.replace(/[x×]/gi, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-').trimEnd();
  while (PIECES.lastIndex < line.length) {
    const found = PIECES.exec(line);
    if (!found) return null;
    pieces.push(/^\d/.test(found[1]) ? readNumber(found[1], decimal) : found[1]);
  }
  return pieces;
}
/* the usual order: powers, then times and divided, then plus and minus. "200 + 10%" takes the tenth from the 200. */
function solve(pieces) {
  let at = 0;
  const isNext = (...signs) => signs.includes(pieces[at]);
  function single() {
    if (isNext('-')) { at++; return -power() }
    if (isNext('(')) { at++; const value = sum(); if (pieces[at++] !== ')') return NaN; return value }
    return typeof pieces[at] === 'number' ? pieces[at++] : NaN;
  }
  function power() { const value = single(); if (!isNext('^')) return value; at++; return value ** power() }
  const endsPercent = () => isNext('%') && typeof pieces[at + 1] !== 'number' && pieces[at + 1] !== '(';
  function share() { let value = power(); if (endsPercent()) { at++; value /= 100 } return value }
  function product() { let value = share(); while (isNext('*', '/')) value = pieces[at++] === '*' ? value * share() : value / share(); return value }
  function sum() {
    let value = product();
    while (isNext('+', '-')) {
      const sign = pieces[at++] === '+' ? 1 : -1, start = at, part = product();
      value += sign * (at === start + 2 && pieces[at - 1] === '%' ? value * part : part);
    }
    return value;
  }
  const value = sum();
  return at === pieces.length && Number.isFinite(value) ? value : null;
}
function solveSum(text, decimal) {
  const pieces = cutPieces(text, decimal);
  // A number alone has nothing to work out.
  return pieces && pieces.length > 1 ? solve(pieces) : null;
}

/* ---------- units ---------- */
/* what each is worth in the first of its kind; temperatures have their own way */
const UNIT_KINDS = [
  { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254, yd: 0.9144 },
  { g: 1, kg: 1000, mg: 0.001, t: 1e6, lb: 453.59237, oz: 28.349523125 },
  { l: 1, ml: 0.001, gal: 3.785411784, cup: 0.24 },
  { s: 1, min: 60, h: 3600, d: 86400, wk: 604800 },
  { MB: 1, KB: 1 / 1024, GB: 1024, TB: 1048576 },
  { 'km/h': 1, mph: 1.609344, 'm/s': 3.6 },
  { '°C': 0, '°F': 0, K: 0 }
];
const UNIT_WORDS = {
  m: 'm metro metros meter meters', km: 'km quilometro quilometros kilometer kilometers', cm: 'cm centimetro centimetros centimeter centimeters', mm: 'mm milimetro milimetros millimeter millimeters',
  mi: 'mi milha milhas mile miles', ft: 'ft pe pes foot feet', in: 'in pol polegada polegadas inch inches', yd: 'yd jarda jardas yard yards',
  g: 'g grama gramas gram grams', kg: 'kg quilo quilos kilo kilos', mg: 'mg', t: 't tonelada toneladas ton tons', lb: 'lb lbs libra libras pound pounds', oz: 'oz onca oncas ounce ounces',
  l: 'l litro litros liter liters', ml: 'ml', gal: 'gal galao galoes gallon gallons', cup: 'xicara xicaras cup cups',
  s: 's seg segundo segundos second seconds', min: 'min minuto minutos minute minutes', h: 'h hora horas hour hours', d: 'd dia dias day days', wk: 'semana semanas week weeks',
  KB: 'kb', MB: 'mb', GB: 'gb', TB: 'tb', 'km/h': 'km/h kmh', mph: 'mph', 'm/s': 'm/s', '°C': 'c °c celsius', '°F': 'f °f fahrenheit', K: 'k kelvin'
};
const COIN_WORDS = {
  BRL: 'real reais r$', USD: 'dolar dolares dollar dollars us$ $', EUR: 'euro euros €', GBP: 'esterlina esterlinas £', JPY: 'iene ienes yen ¥', CAD: '', AUD: '', CHF: 'franco francos', CNY: 'yuan', MXN: '', SEK: '', NOK: '', DKK: '',
  NZD: '', PLN: '', CZK: '', HUF: '', RON: '', TRY: '', INR: 'rupia rupias rupee rupees', KRW: '', SGD: '', HKD: '', THB: '', ZAR: '', IDR: '', ILS: '', ISK: '', MYR: '', PHP: ''
};
const wordTable = (words, own = key => key) => new Map(Object.entries(words).flatMap(([key, list]) => [own(key), ...list.split(' ')].filter(Boolean).map(word => [word, key])));
const unitNamed = wordTable(UNIT_WORDS, () => ''), coinNamed = wordTable(COIN_WORDS, key => key.toLowerCase());
const plainWord = word => word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const toCelsius = { '°C': v => v, '°F': v => (v - 32) / 1.8, K: v => v - 273.15 }, fromCelsius = { '°C': v => v, '°F': v => v * 1.8 + 32, K: v => v + 273.15 };
function convertUnit(amount, from, to) {
  const kind = UNIT_KINDS.find(kind => from in kind);
  if (!(to in kind)) return null;
  return from in toCelsius ? fromCelsius[to](toCelsius[from](amount)) : amount * kind[from] / kind[to];
}

/* ---------- reading the line ---------- */
const NUMBER = '(-?\\d[\\d.,]*)', INTO = '\\s+(?:em|para|to|in|=)\\s+';
const PERCENT_OF = new RegExp(`^${NUMBER}\\s*%\\s*(?:de|do|da|of)\\s+${NUMBER}$`, 'i');
const CONVERSION = new RegExp(`^${NUMBER}\\s*([^\\d\\s.,]+)(?:${INTO}(\\S+))?$`, 'i'), SIGN_FIRST = new RegExp(`^(r\\$|us\\$|[$€£¥])\\s*${NUMBER}(.*)$`, 'i');

/* { value }, { value, unit }, { coins: { amount, from, to } } still without its rate, or null when it is nothing known */
function readQuestion(text, { decimal, coin }) {
  const line = text.trim().replace(/\s*=$/, '').replace(SIGN_FIRST, '$2 $1$3'), percent = line.match(PERCENT_OF);
  if (percent) return { value: readNumber(percent[1], decimal) / 100 * readNumber(percent[2], decimal) };
  const found = line.match(CONVERSION);
  if (found) {
    const amount = readNumber(found[1], decimal), [from, to] = [found[2], found[3] ?? ''].map(plainWord);
    if (unitNamed.has(from) && unitNamed.has(to)) {
      const unit = unitNamed.get(to), value = convertUnit(amount, unitNamed.get(from), unit);
      return value == null ? null : { value, unit };
    }
    const target = to ? coinNamed.get(to) : coin;
    if (coinNamed.has(from) && target && coinNamed.get(from) !== target) return { coins: { amount, from: coinNamed.get(from), to: target } };
  }
  const value = solveSum(line, decimal);
  return value == null ? null : { value };
}
