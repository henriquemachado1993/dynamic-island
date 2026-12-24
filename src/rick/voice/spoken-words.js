/* What was heard, made ready to be read as if it had been typed. */

/* "E aí, Rick," as it may be written down: Rick, Ric, Hrique */
const CALLS_RICK = /^(?:(?:e a[ií]|ei|oi|ol[aá]|hey|hi|ok)[\s,]+)?h?ri(?:ck|c|k|que|cky)\b[\s,.!?:]*/i;
/* The model picks the language by itself, and now and then writes English in Russian letters: "Опен Ютуб". Read aloud
   they are still the same words, so each letter goes back to ours. */
const RUSSIAN_LETTERS = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye' };
const inOurLetters = text => text.replace(/\p{Script=Cyrillic}/gu, letter => RUSSIAN_LETTERS[letter.toLowerCase()] ?? letter);
const NO_LETTERS_HERE = /^[^\p{Script=Latin}\d]*$/u;
/* '' when nothing in it can be read */
function cleanSpeech(heard) {
  const text = inOurLetters(heard.trim());
  if (NO_LETTERS_HERE.test(text)) return '';
  const asked = text.replace(CALLS_RICK, '').replace(/[.\s]+$/, '').trim();
  return asked ? asked[0].toUpperCase() + asked.slice(1) : '';
}
const onlyCalled = heard => !!heard.trim() && !cleanSpeech(heard) && CALLS_RICK.test(heard.trim());

const SAID_YES = new Set(['sim', 'pode', 'pode sim', 'sim pode', 'pode fazer', 'sim pode fazer', 'faz', 'faca', 'pode ir', 'confirmo', 'claro', 'ok', 'isso', 'isso mesmo', 'yes', 'yeah', 'yep', 'do it', 'yes do it', 'go ahead', 'sure', 'okay']);
/* the words of who gives leave, and of the button. They are also what is asked for by name after a text was read. */
const GIVES_LEAVE = new Set(['permitir', 'permite', 'permito', 'permitido', 'pode permitir', 'sim permitir', 'sim permite', 'autorizar', 'autoriza', 'autorizo', 'autorizado', 'aprovar', 'aprova', 'aprovo', 'aprovado', 'confirmar', 'confirma', 'confirmo', 'confirmado', 'fazer', 'pode fazer', 'allow', 'allow it', 'yes allow', 'yes allow it', 'approve', 'approve it', 'approved', 'confirm', 'confirmed', 'authorize', 'permit']);
const SAID_NO = new Set(['nao', 'nao pode', 'nao permitir', 'nao permite', 'nao permito', 'nao autorizo', 'negar', 'nega', 'nego', 'recusar', 'recusa', 'recuso', 'deny', 'dont allow', 'do not allow', 'nao faz', 'nao faca', 'cancela', 'cancelar', 'cancele', 'para', 'pare', 'esquece', 'esqueca', 'deixa', 'deixa pra la', 'deixa para la', 'nao deixa pra la', 'nao deixa para la', 'no', 'nope', 'cancel', 'stop', 'never mind', 'no never mind', 'dont']);
/* the whole of it has to be the answer: "sim, e apaga o resto" is another request */
const barely = text => plainWord(text).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean).join(' ');
function spokenAnswer(text) {
  const words = barely(text);
  return SAID_YES.has(words) || GIVES_LEAVE.has(words) ? 'yes' : SAID_NO.has(words) ? 'no' : '';
}
/* "Rick, permitir": a loose yes may come from the television, and hardly ever with his name */
const permitsByName = heard => CALLS_RICK.test(heard.trim()) && GIVES_LEAVE.has(barely(cleanSpeech(heard)));
