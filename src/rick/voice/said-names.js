/* Names Rick gets wrong, written by the user the way they sound. Those most used are already known in Rust
   (voice/speech/spoken), and one written here wins over them. The screen keeps the name as it is: only the voice changes. */

const LONGEST_NAME = 60;
/* { name, sound, language, addedAt }: what sounds right in one language is wrong in the other */
const saidNames = collection('ricksaidnames');
const isWholeName = ({ name, sound }) => !!name.trim() && !!sound.trim();
/* `language` as "pt-BR" */
const namesToSay = language => saidNames.all().filter(said => localeOf(said.language) === language && isWholeName(said)).map(({ name, sound }) => ({ name, sound }));

/* ---------- in the page of his voice ---------- */
/* the newest first: the one just added is the first field */
const namesShown = () => saidNames.all().filter(({ language }) => language === languageInUse()).sort((a, b) => b.addedAt - a.addedAt);
const nameField = (said, part) => `<input class="field g" data-text="saidname" data-id="${esc(said.id)}" data-part="${part}" maxlength="${LONGEST_NAME}" value="${esc(said[part])}" placeholder="${tr(`names.${part}_hint`)}" aria-label="${tr('names.' + part)}" autocomplete="off">`;
const nameRow = said => `<div class="row said-name">${nameField(said, 'name')}${nameField(said, 'sound')}${bt('saidhear:' + esc(said.id), 'play', tr('names.hear'), 'sm')}${bt('saiddrop:' + esc(said.id), 'trash', tr('names.drop'), 'sm')}</div>`;
const namesCard = () => `<div class="group-name">${tr('names.title')}</div><div class="hint">${tr('names.hint')}</div>${undoRow('set')}` + inCard(`<button class="row" data-do="saidadd">${I('plus')}<span class="g">${tr('names.add')}</span></button>${namesShown().map(nameRow).join('')}`);
const dropEmptyNames = () => saidNames.all().filter(({ name, sound }) => !name.trim() && !sound.trim()).forEach(({ id }) => saidNames.remove(id));

const { draw: drawVoices, opens: openVoices } = RICK_PARTS.rickspeak;
Object.assign(RICK_PARTS.rickspeak, {
  opens() { dropEmptyNames(); openVoices() },
  draw: () => drawVoices() + (cfg.rick.voice.speaks && speeches ? namesCard() : '')
});
document.addEventListener('input', ({ target }) => {
  const { text, id, part } = target.dataset ?? {}, said = text === 'saidname' && saidNames.find(id);
  if (!said) return;
  saidNames.put({ ...said, [part]: target.value });
  // The field already shows this: rebuilding it would lose the caret.
  html = V[key()]();
});
Object.assign(A, {
  saidadd() { dropEmptyNames(); saidNames.add({ name: '', sound: '', language: languageInUse(), addedAt: Date.now() }); draw(); typeIn('saidname') },
  saiddrop(id) { const said = saidNames.find(id); saidNames.remove(id); if (said.name.trim() || said.sound.trim()) offerUndo('set', tr('names.dropped'), () => saidNames.put(said)) },
  async saidhear(id) {
    const { name, sound, language } = saidNames.find(id), text = name.trim() || sound.trim(), speech = speechInUse();
    if (!text) return;
    stopSample();
    // The microphone would take it for a request.
    if (rickEars) closeEars();
    await tryVoice(speech.id, voiceInUse(speech)?.id ?? '', language, text) || await tryVoice('windows', '', language, text);
  }
});
