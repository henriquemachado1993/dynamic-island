/* What the user calls each program and site: "cs" is Counter-Strike 2. Told by them, "quando eu disser cs, abre o
   Counter-Strike 2", or learned when the AI had to find out what a name was, so that the next time it opens at once.
   Everything learned is shown when it happens, with an undo, and stays in the Memory page. */

/* { name, opens, isTold, addedAt }: `opens` is the name it has in this computer, or in the list of sites */
const openingNames = collection('rickopeningnames');
const namesTaught = () => openingNames.all().map(({ name, opens, isTold }) => ({ name, opens, isTold: !!isTold }));
const sameName = (one, other) => plainWord(one).replace(/[^a-z0-9]/g, '') === plainWord(other).replace(/[^a-z0-9]/g, '');
function teachName(name, opens, isTold) {
  const before = openingNames.all().find(one => sameName(one.name, name));
  if (before) openingNames.put({ ...before, opens, isTold: isTold || before.isTold });
  const { id } = before ?? openingNames.add({ name, opens, isTold, addedAt: Date.now() });
  return () => before ? openingNames.put(before) : openingNames.remove(id);
}

/* ---------- told by the user ---------- */
const TEACHES = [/^(?:sempre que|quando|toda vez que|se) eu (?:disser|falar|pedir|escrever|digitar|chamar)\s+(?:(?:para|pra) abrir\s+)?(?:o\s+|a\s+)?(.+?)\s*,?\s+(?:voce\s+)?(?:abr[aei]|abrir|e (?:para|pra) abrir|quero dizer|significa)\s+(?:(?:o|a)\s+)?(.+)$/, /^(?:when|whenever|if) i (?:say|ask for|type|write)\s+(?:the\s+)?(.+?)\s*,?\s+(?:open|i mean|it means)\s+(?:the\s+)?(.+)$/];
const LONGEST_TAUGHT = 40;
function nameTaught(text) {
  const said = plainWord(text).trim().replace(/["“”'‘’]/g, '').replace(/[.!?\s]+$/, ''), found = TEACHES.map(form => said.match(form)).find(Boolean);
  // With another order in it, it is a routine, and those are of the AI.
  if (!found || SECOND_REQUEST.test(` ${found[2]} `)) return null;
  const [, name, opens] = found;
  return name.length <= LONGEST_TAUGHT ? { name: name.replace(/[\s,]+$/, ''), opens } : null;
}
/* returns whether it was kept */
async function teachesName(text, isSpoken) {
  const taught = cfg.rick.on && nameTaught(text), opens = taught && await invoke('rick_opens_what', { asked: taught.opens });
  if (!opens) return false;
  const undo = teachName(taught.name, opens, true);
  showHunch(text, isSpoken, { say: tr('opens.kept', { name: taught.name, opens }), acts: [{ icon: 'memory', what: tr('opens.row', { name: taught.name, opens }), detail: '', undo }] });
  return true;
}
/* said alone, only a name the user told counts: one learned from "open that" could be any word */
const nameSaidAlone = text => openingNames.all().find(({ name, isTold }) => isTold && sameName(name, text.replace(/[.!?\s]+$/, '')))?.name ?? '';

/* ---------- learned from what the AI opened ---------- */
/* these mean another thing each time */
const CHANGES_EACH_TIME = /\b(?:ultim[ao]|aquel[ea]|ess[ea]|est[ea]|isso|outr[ao]|nov[ao]|mesm[ao]|qualquer|algum|alguma|recente|last|that|this|other|another|new|same|any|some|recent|latest)\b/;
const MOST_WORDS = 4, STILL_ABOUT_IT_MS = 60000;
const mayBeAName = name => !!name && name.split(/\s+/).length <= MOST_WORDS && !CHANGES_EACH_TIME.test(name);
/* what was asked for and is not known yet, while he asks which one it is */
let namePending = null;
/* `talk.opened` are the names of what the AI opened in this request */
function learnFromOpening(talk) {
  const own = nameToOpen(talk.text), pending = !own && namePending && Date.now() - namePending.at < STILL_ABOUT_IT_MS ? namePending.name : '', name = own || pending;
  namePending = null;
  if (!cfg.rick.learns || !mayBeAName(name) || talk.told?.fail || talk.told?.refused) return;
  if (!talk.acts.length) { if (talk.told.say.trim().endsWith('?')) namePending = { name, at: Date.now() }; return }
  const [opens] = talk.opened ?? [];
  if (talk.acts.length !== 1 || !opens || sameName(opens, name)) return;
  talk.acts.push({ icon: 'memory', what: tr('opens.learned'), detail: tr('opens.row', { name, opens }), undo: teachName(name, opens, false) });
}
