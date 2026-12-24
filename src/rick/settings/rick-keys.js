/* The AIs used with an API key: pasting it, and taking it away. The key goes straight to the Credential Manager of
   Windows (key_vault.rs) and is never kept, nor shown again, by the page. */

const KEY_PAGES = { anthropic: 'https://platform.claude.com/settings/keys', openai: 'https://platform.openai.com/api-keys', gemini: 'https://aistudio.google.com/apikey' };
const keyedMinds = () => (mindsFound ?? []).filter(({ needs_key }) => needs_key);
const isMissingKey = id => { const found = foundMind(id); return !!found?.needs_key && !found.is_here };
const keysSummary = () => keyedMinds().filter(({ is_here }) => is_here).map(({ id }) => mindName(id)).join(', ') || tr('rick.keys_none');
let refusedKey = '';

const keyForm = id => `<div class="row"><input class="field" type="password" data-text="rickkey" data-key-of="${id}" placeholder="${tr('rick.key_paste')}" autocomplete="off" spellcheck="false" aria-label="${tr('rick.key_paste')}"><button class="p a fix" data-do="keysave:${id}">${tr('rick.key_save')}</button></div>
  <button class="row" data-do="keypage:${id}">${I('open')}<span class="g">${tr('rick.key_make')}</span></button>`;
const keyKept = id => `<button class="row" data-do="keyforget:${id}">${I('trash')}<span class="g">${tr('rick.key_forget')}</span></button>`;
const vaultCard = ({ id, is_here }) => `<div class="card"><div class="row">${I(is_here ? 'ok' : 'key')}<span class="g">${mindName(id)}<small class="wrap">${refusedKey === id ? tr('rick.key_odd') : is_here ? tr('rick.key_here') : tr(ABOUT_MINDS[id])}</small></span></div>${is_here ? keyKept(id) : keyForm(id)}</div>`;
SUB.rickkeys = () => back(tr('rick.keys'), 'rick') + `<div class="hint">${tr('rick.keys_hint')}</div>` + (mindsFound ? keyedMinds().map(vaultCard).join('') : `<div class="hint">${tr('rick.looking')}</div>`);

async function saveKey(id) {
  const field = view.querySelector(`[data-key-of="${id}"]`), key = field.value.trim();
  if (!key) return;
  field.value = ''; field.blur();
  // It was probably copied, and the list of what was copied is on the screen of whoever opens it.
  clips = clips.filter(({ text }) => text?.trim() !== key);
  refusedKey = await invoke('rick_key', { id, key }) ? '' : id;
  if (!refusedKey) changeMind(id, { on: false, passed: false });
  await findMinds();
  if (refusedKey) return;
  // It is turned on only after passing, so the test comes right away.
  S.sub = 'rick'; draw();
  A.mindtest(id); draw();
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.text === 'rickkey') saveKey(e.target.dataset.keyOf) });
Object.assign(A, {
  keysave(id) { saveKey(id) },
  keypage(id) { invoke('open_link', { address: KEY_PAGES[id] }) },
  async keyforget(id) { await invoke('rick_key', { id, key: null }); changeMind(id, { on: false, passed: false }); findMinds() }
});
