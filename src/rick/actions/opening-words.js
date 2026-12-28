/* "Abre o YouTube pra mim", "open Discord": opened at once, without any AI. Here only the name is taken out of the words;
   what it is, and whether it may be opened, is found in Rust (src-tauri/src/rick/at_once.rs). A name that is of nothing, or
   of two things, is a doubt, and the request goes on as any other. */

/* the ear also writes "abri" for "abre" */
const OPENS_IT = /^(?:(?:(?:e ai|ei|oi|ola|ok|hey|hi)[\s,]+)?(?:rick|rike|ric|rik)[\s,]+)?(?:(?:voce |vc )?(?:pode|consegue|poderia|can you|could you|please|por favor)[\s,]+)?(?:me )?(?:abr[aei]|abrir|inici[ae]|iniciar|execut[ae]|executar|rod[ae]|rodar|entr[ae] n[oa]|entrar n[oa]|open|launch|start|run)\s+/;
const BEFORE_THE_NAME = /^(?:(?:o|a|os|as|um|uma|the|meu|minha|my)\s+)?(?:(?:programa|aplicativo|app|jogo|site|pagina|game|program|website)\s+(?:(?:do|da|de|of)\s+)?(?:(?:o|a|the)\s+)?)?/;
const AFTER_THE_NAME = /(?:[\s,]+(?:(?:pra|para) mim|por favor|por gentileza|please|for me|agora|now|ai|rapidinho))+$/;
const IN_A_BROWSER = /\s+(?:n[oa]|com [oa]|pel[oa]|usando [oa]|in|on|with|using)\s+(?:the\s+)?(?:navegador\s+)?(?:google\s+|microsoft\s+|mozilla\s+)?(chrome|edge|firefox|brave|opera gx|opera|vivaldi)$/;
const LONGEST_OPENED = 60;
const withoutEnd = said => said.replace(/[.!?\s]+$/, '').replace(AFTER_THE_NAME, '');
/* the browser that was asked for by name, and the text without it */
function browserAsked(text) {
  const written = text.normalize('NFC').trim(), said = withoutEnd(plainWord(written)), found = said.match(IN_A_BROWSER);
  return found ? { browser: found[1], rest: written.slice(0, found.index) } : { browser: '', rest: written };
}
/* the name of what is to be opened, without accents, or '' */
function nameToOpen(text) {
  const said = plainWord(text).trim().replace(/[.!?\s]+$/, ''), start = said.match(OPENS_IT);
  if (!start || SECOND_REQUEST.test(` ${plainSentence(text)} `)) return '';
  const name = said.slice(start[0].length).replace(AFTER_THE_NAME, '').replace(BEFORE_THE_NAME, '').trim();
  return name.length <= LONGEST_OPENED ? name : '';
}
/* { name } to open, { words, place } to look for, and whether to play the first, and the `browser` for both, or null */
function openingAsked(text) {
  const { browser, rest } = browserAsked(text), search = searchAsked(rest);
  if (search) return { ...search, browser };
  const name = nameToOpen(rest) || (isAnsweringRick() ? '' : nameSaidAlone(rest));
  return name ? { name, browser } : null;
}
/* returns whether it was opened */
async function opensAtOnce(text, isSpoken) {
  if (!cfg.rick.on) return false;
  if (await teachesName(text, isSpoken)) return true;
  const opening = openingAsked(text), opened = opening && await invoke('rick_open_at_once', { opening, taught: namesTaught(), mode: cfg.rick.mode });
  if (!opened) return false;
  const { icon, what, detail } = lookOf(opened), { name, words } = opened.facts;
  tellOrder(text, opened);
  showHunch(text, isSpoken, { say: words ? tr('rick.searching', { words, name }) : tr('rick.opening', { name }), acts: [{ icon, what, detail, undo: null }] });
  // With a game over the island, only a sound tells that it was done.
  if (S.covered) cueEars('done');
  return true;
}
