/* "Esquece essa conversa": the conversation with Rick goes on by itself, with nothing to manage, and this is for who wants
   it gone. Rust keeps it (conversation.rs). */

/* the wait for Rust to forget it, before anything else is asked */
let forgettingTalk = null;
/* the whole of what was said has to be it: "nova conversa com a Ana amanhã" is another request */
const FORGETS_TALK = /^(?:(?:vamos |quero |pode )?(?:comecar?|comece|iniciar?|inicie|abrir?|abra|start|begin|open) )?(?:uma |a |an )?(?:nova conversa|conversa nova|new conversation|new chat)(?: please| por favor)?$|^(?:recomecar?|recomece|esquecer?|esqueca|forget) (?:a |essa |esta |nossa |this |the |our )?(?:conversa|conversation|chat)$/;
const asksToForget = text => FORGETS_TALK.test(plainWord(text).split(/[^a-z0-9]+/).filter(Boolean).join(' '));

function forgetTalk(text, isSpoken = false) {
  wokenAt = 0;
  forgettingTalk = invoke('rick_forget_talk');
  dropTalksHere(); pastTalks = null;
  if (isThreadOpen) forgettingTalk.then(readPast);
  sayAtOnce(text, tr('rick.talk_forgotten'), isSpoken);
}
