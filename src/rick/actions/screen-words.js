/* "Abre o segundo vídeo", "clica em Início", "vai para a aba do Gmail", "volta": done in the window in front at once, without
   any AI. What the words point at is found in Rust (src-tauri/src/rick/sight), and any doubt goes on to the AI. */

const CALLED_FIRST = '^(?:(?:(?:e ai|ei|oi|ola|ok|hey|hi)[\\s,]+)?(?:rick|rike|ric|rik)[\\s,]+)?(?:(?:voce |vc )?(?:pode|consegue|poderia|can you|could you|please|por favor)[\\s,]+)?(?:me )?';
const ORDERS_IN_WORDS = { primeir: 1, segund: 2, terceir: 3, quart: 4, quint: 5, sext: 6, ultim: -1, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, last: -1 };
const PRESSES = 'cli(?:ca|car|que|ck)|clik|click|apert[ae]r?|pression[ae]r?|press|tap|toca|toque';
const ORDERED_VIDEO = new RegExp(`${CALLED_FIRST}(?:abr[aei]|abrir|${PRESSES}|toc[ae]r?|coloc[ae]r?|poe|bot[ae]r?|da play|assistir|ver|open|play|watch)\\s+(?:n?[oa]\\s+|em\\s+|on\\s+|the\\s+)*(${Object.keys(ORDERS_IN_WORDS).join('|')})[oa]?\\s+video$`);
const GOES_TO_TAB = new RegExp(`${CALLED_FIRST}(?:vai|va|ir|muda|mude|troca|troque|volta|abr[aei]|${PRESSES}|go|switch)\\s+(?:para\\s+|pra\\s+|to\\s+|na?\\s+)?(?:a\\s+|o\\s+|the\\s+)?(?:(?:aba|guia)\\s+(?:d[oae]\\s+)?(.+)|(.+)\\s+tab)$`);
const PRESSES_IT = new RegExp(`${CALLED_FIRST}(?:${PRESSES})\\s+(?:em\\s+|n[oa]s?\\s+|on\\s+)?(?:(?:o|a|the)\\s+)?(?:(?:botao|link|opcao|menu|button|option)\\s+(?:(?:de|do|da)\\s+)?)?(.+)$`);
const GOES_BACK = new RegExp(`${CALLED_FIRST}(?:volta|voltar|volte|go back|back)(?:\\s+(?:para\\s+|pra\\s+|to\\s+)?(?:a\\s+|the\\s+)?(?:pagina(?:\\s+anterior)?|previous page|page|tras))?$`);
/* { what, name, order } or null */
function pointedAt(text) {
  const said = withoutEnd(plainWord(text).trim());
  if (SECOND_REQUEST.test(` ${plainSentence(text)} `)) return null;
  const video = said.match(ORDERED_VIDEO), tab = said.match(GOES_TO_TAB), pressed = said.match(PRESSES_IT);
  if (video) return { what: 'video', name: '', order: ORDERS_IN_WORDS[video[1]] };
  if (GOES_BACK.test(said)) return { what: 'back', name: '', order: 0 };
  if (tab) return { what: 'tab', name: tab[1] ?? tab[2], order: 0 };
  // "Toca" is mostly for music, and only here for what has a number.
  return pressed && !/^(?:\S+\s+)*?toc|^(?:\S+\s+)*?toqu/.test(said) ? { what: 'any', name: pressed[1], order: 0 } : null;
}
/* "the notes tab" is of the island before it is of the browser */
function opensIslandTab(text, { name }) {
  const order = tabOrder(plainSentence(name));
  if (!order || whyNot(order)) return false;
  tellOrder(text, order);
  ISLAND_ACTIONS[order.name].run(order.input); draw();
  return true;
}
/* returns whether it was clicked, or a tab of the island was opened */
async function clicksAtOnce(text, isSpoken) {
  const wanted = cfg.rick.on ? pointedAt(text) : null, pointed = cfg.rick.sees ? wanted : null;
  if (wanted?.what === 'tab' && opensIslandTab(text, wanted)) return true;
  const clicked = pointed && await invoke('rick_click_at_once', { pointedAt: pointed, mode: cfg.rick.mode });
  if (!clicked) return false;
  const { icon, what, detail } = lookOf(clicked);
  // The AI hears that something was clicked, and not what was written there.
  tellOrder(text, { name: clicked.name, input: {} });
  showHunch(text, isSpoken, { say: '', acts: [{ icon, what, detail, undo: null }] });
  if (S.covered) cueEars('done');
  return true;
}
