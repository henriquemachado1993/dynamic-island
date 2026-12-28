/* "Abre o YouTube pra mim", "open Discord": opened at once, without any AI. Here only the name is taken out of the words;
   what it is, and whether it may be opened, is found in Rust (src-tauri/src/rick/at_once.rs). A name that is of nothing, or
   of two things, is a doubt, and the request goes on as any other. */

/* the ear also writes "abri" for "abre" */
const OPENS_IT = /^(?:(?:(?:e ai|ei|oi|ola|ok|hey|hi)[\s,]+)?(?:rick|rike|ric|rik)[\s,]+)?(?:(?:voce |vc )?(?:pode|consegue|poderia|can you|could you|please|por favor)[\s,]+)?(?:me )?(?:abr[aei]|abrir|inici[ae]|iniciar|execut[ae]|executar|rod[ae]|rodar|entr[ae] n[oa]|entrar n[oa]|open|launch|start|run)\s+/;
const BEFORE_THE_NAME = /^(?:(?:o|a|os|as|um|uma|the|meu|minha|my)\s+)?(?:(?:programa|aplicativo|app|jogo|site|pagina|game|program|website)\s+(?:(?:do|da|de|of)\s+)?(?:(?:o|a|the)\s+)?)?/;
const AFTER_THE_NAME = /(?:[\s,]+(?:(?:pra|para) mim|por favor|por gentileza|please|for me|agora|now|ai|rapidinho))+$/;
const LONGEST_OPENED = 60;
/* the name of what is to be opened, without accents, or '' */
function nameToOpen(text) {
  const said = plainWord(text).trim().replace(/[.!?\s]+$/, ''), start = said.match(OPENS_IT);
  if (!start || SECOND_REQUEST.test(` ${plainSentence(text)} `)) return '';
  const name = said.slice(start[0].length).replace(AFTER_THE_NAME, '').replace(BEFORE_THE_NAME, '').trim();
  return name.length <= LONGEST_OPENED ? name : '';
}
/* returns whether it was opened */
async function opensAtOnce(text, isSpoken) {
  const asked = cfg.rick.on ? nameToOpen(text) : '';
  const opened = asked && await invoke('rick_open_at_once', { asked, mode: cfg.rick.mode });
  if (!opened) return false;
  const { icon, what, detail } = lookOf(opened);
  tellOrder(text, opened);
  showHunch(text, isSpoken, { say: tr('rick.opening', { name: opened.facts.name }), acts: [{ icon, what, detail, undo: null }] });
  // With a game over the island, only a sound tells that it was done.
  if (S.covered) cueEars('done');
  return true;
}
