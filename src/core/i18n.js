/* The island's languages. Each one is a file in src/lang; to add another, copy one and list it in index.html. */

const LANGUAGES = {};
const FALLBACK_LANGUAGE = 'en';
const systemLanguage = () => navigator.languages.map(tag => tag.slice(0, 2)).find(code => LANGUAGES[code]) ?? FALLBACK_LANGUAGE;
const languageInUse = () => LANGUAGES[cfg.lang] ? cfg.lang : systemLanguage();
/* as Windows writes it; one the island is not written in stays as it came */
const localeOf = code => LANGUAGES[code]?.['language.locale'] ?? code;
const locale = () => localeOf(languageInUse());

/* tr('download.count', { n: 2 }): the text in the user's language, with its {n} filled in.
   A text that depends on a count has one version for each plural form. */
function tr(key, values = {}) {
  const text = LANGUAGES[languageInUse()][key] ?? LANGUAGES[FALLBACK_LANGUAGE][key] ?? key;
  const chosen = typeof text === 'string' ? text : text[new Intl.PluralRules(locale()).select(values.n)] ?? text.other;
  return chosen.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}
const oneDecimal = number => number.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dateText = (date, parts) => date.toLocaleString(locale(), { hourCycle: 'h23', ...parts });
/* letters for the calendar's header, from Sunday */
const weekdayLetters = () => Array.from({ length: 7 }, (_, day) => dateText(new Date(2023, 0, 1 + day), { weekday: 'narrow' }));

/* what lives outside the page's own drawing */
function applyLanguage() {
  document.documentElement.lang = locale();
  bub.setAttribute('aria-label', tr('island.switch'));
  invoke('name_tray', { show: tr('tuck.show'), exit: tr('settings.quit') });
}
const languageRow = () => line(tr('settings.language'), seg('lang', [['auto', tr('settings.automatic')], ...Object.entries(LANGUAGES).map(([code, texts]) => [code, texts['language.name']])]));
