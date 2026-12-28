/* "Procura bolo de cenoura no YouTube", "toca Queen no Spotify": looked for inside the site at once, without any AI. Which
   sites can be searched is only known in Rust (site_searches.rs), so "procura o contrato nos documentos" goes on to the AI. */

const LOOKS_FOR = 'procur[ae]r?|procurar por|pesquis[ae]r?|busc[ae]r?|search(?: for)?|look for|look up', PLAYS = 'toc[ae]r?|toque|bot[ae]r?|coloc[ae]r?|coloque|poe|ouvir|assistir|play|watch|listen to';
const IN_IT = '(?:n[oa]s?|em|pelo|pela|in|on)', ASKS_FIRST = '^(?:(?:(?:e ai|ei|oi|ola|ok|hey|hi)[\\s,]+)?(?:rick|rike|ric|rik)[\\s,]+)?(?:(?:voce |vc )?(?:pode|consegue|poderia|can you|could you|please|por favor|quero|i want to)[\\s,]+)?(?:me )?';
const WORDS_THEN_PLACE = new RegExp(`${ASKS_FIRST}(?:${LOOKS_FOR}|${PLAYS})\\s+(?:por\\s+)?(.+)\\s+${IN_IT}\\s+(?:o\\s+|a\\s+|the\\s+)?(\\S+(?:\\s\\S+){0,2})$`);
const PLACE_THEN_WORDS = new RegExp(`${ASKS_FIRST}(?:${LOOKS_FOR})\\s+${IN_IT}\\s+(?:o\\s+|a\\s+|the\\s+)?(.+)$`);
const OPENS_AND_LOOKS = new RegExp(`${ASKS_FIRST}(?:abr[aei]|abrir|open|entr[ae] n[oa])\\s+(?:o\\s+|a\\s+|the\\s+)?(\\S+(?:\\s\\S+){0,2}?)\\s+(?:e|and)\\s+(?:me\\s+)?(?:${LOOKS_FOR}|${PLAYS})\\s+(?:por\\s+)?(.+)$`);
const PLAYS_IT = /\b(?:toc[ae]r?|toque|bot[ae]r?|coloc[ae]r?|coloque|poe|ouvir|assistir|play|watch|listen to)\s+(?:por\s+)?$/;
/* "my PRs" are in the island, or in an account: not something for everyone to find */
const IS_THEIRS = /^(?:(?:o|a|os|as)\s+)?(?:meus?|minhas?|my)\b/;
/* "the next song on Spotify" is an order to what is playing, and "a song" is nothing to look for */
const NOTHING_TO_FIND = /^(?:(?:a|o|as|os|uma?|the|an?|essa|esta|this)\s+)?(?:(?:proxim[ao]|anterior|next|previous|outra|another)\b.*|musicas?|videos?|som|songs?|music|algo|alguma coisa|something|(?:pra|para|to)\b.*)$/;
/* { words, place } with the words as they were written, or null. With `words` empty, they come after the name of the place. */
function searchAsked(text) {
  const written = text.normalize('NFC').trim().replace(/[.!?\s]+$/, ''), end = plainWord(written).replace(AFTER_THE_NAME, '').length;
  const whole = written.slice(0, end), said = plainWord(whole);
  // The letters stay in their place without the accents, or the words could not be taken from what was written.
  if (said.length !== whole.length) return null;
  const both = said.match(OPENS_AND_LOOKS);
  // The words are always the last of the text here, and the first after the verb below.
  if (both) return withWords(whole.slice(-both[2].length), both[1], PLAYS_IT.test(said.slice(0, -both[2].length)));
  const placeFirst = said.match(PLACE_THEN_WORDS);
  if (placeFirst) return { words: '', place: whole.slice(-placeFirst[1].length) };
  const last = said.match(WORDS_THEN_PLACE);
  if (!last) return null;
  const at = said.lastIndexOf(last[1], said.length - last[2].length - 1);
  return withWords(whole.slice(at, at + last[1].length), last[2], PLAYS_IT.test(said.slice(0, at)));
}
/* playing the first one is a click, so it needs his eyes */
const withWords = (words, place, plays) => [NOTHING_TO_FIND, IS_THEIRS].some(form => form.test(plainWord(words))) ? null : { words, place, ...(plays && cfg.rick.sees && { plays }) };
