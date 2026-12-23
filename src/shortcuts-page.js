/* The page with every shortcut: the ones to choose, and the gestures and keys that are always the same. */

const GESTURES = {
  closed: ['click', 'swipe', 'pull', 'push', 'hold', 'carry', 'wheel'],
  open: ['close', 'slide', 'order']
};
/* a key said in words is a text; the others are the same in every language */
const ISLAND_KEYS = [['arrows', 'keys.arrows'], ['press', 'Enter'], ['go', '1 – 9'], ['back', 'Backspace'], ['move', 'keys.alt_arrows'], ['leave', 'Esc']];

const shortcutHint = name => S.rec === name ? tr('keys.hint') : shortcutFails[name] || (keysOf(name) && !shortcutWorks(name)) ? esc(failText(name)) : '';
function shortcutRow(name) {
  const keys = keysOf(name), hint = shortcutHint(name);
  return `<div class="row"><span class="g wrap">${tr('keys.' + name)}${hint ? `<small class="wrap">${hint}</small>` : ''}</span><button class="p fix" data-do="record:${name}">${S.rec === name ? tr('keys.press') : keys ? esc(keys.label) : tr('keys.off')}</button></div>`;
}
const listedKey = (what, keys) => `<div class="row"><span class="g wrap">${what}</span><small>${keys}</small></div>`;
const keyCard = (title, rows) => `<div class="group-title">${title}</div><div class="card">${rows.join('')}</div>`;
const gestureCard = when => keyCard(tr('gesture.' + when), GESTURES[when].map(name => listedKey(tr(`gesture.${name}_does`), tr('gesture.' + name))));
const noteKeys = () => Object.entries(NOTE_TOOLS).filter(([, [, letter]]) => letter).map(([name, [, letter]]) => listedKey(tr('notes.' + name), `Ctrl + ${letter.toUpperCase()}`));

const shortcutsSummary = () => cfg.keys ? esc(cfg.keys.label) : tr('keys.off');
SUB.keys = () => back(tr('keys.title')) + keyCard(tr('keys.anywhere'), SHORTCUT_NAMES.map(shortcutRow)) + `<div class="hint">${tr('keys.click_to_change')}</div>`
  + gestureCard('closed') + gestureCard('open')
  + keyCard(tr('keys.inside'), ISLAND_KEYS.map(([does, key]) => listedKey(tr(`keys.${does}_does`), key.startsWith('keys.') ? tr(key) : key)))
  + (tabOn('notes') ? keyCard(tr('keys.in_notes'), noteKeys()) : '');
