/* The page with every shortcut: the ones to choose, and the gestures and keys that are always the same. */

const GESTURES = {
  closed: ['click', 'swipe', 'pull', 'push', 'hold', 'carry', 'wheel'],
  open: ['close', 'slide', 'order']
};
/* a key said in words is a text; the others are the same in every language */
const ISLAND_KEYS = [['arrows', 'keys.arrows'], ['press', 'Enter'], ['go', '1 – 9'], ['back', 'Backspace'], ['move', 'keys.alt_arrows'], ['leave', 'Esc']];

const hasFailed = name => !!shortcutFails[name] || (!!keysOf(name) && !shortcutWorks(name));
const shortcutHint = name => S.rec === name ? `<small class="wrap">${tr('keys.hint')}</small>` : hasFailed(name) ? `<small class="wrap warned">${esc(failText(name))}</small>` : '';
const shortcutTools = name => (isChanged(name) ? bt('shortcutreset:' + name, 'redo', tr('keys.reset'), 'n sm') : '') + (keysOf(name) ? bt('shortcutoff:' + name, 'x', tr('keys.turn_off'), 'n sm') : '');
function shortcutRow(name) {
  const keys = keysOf(name), look = S.rec === name ? ' a' : keys ? '' : ' unset';
  return `<div class="row"><span class="g wrap">${tr('keys.' + name)}${shortcutHint(name)}</span>${S.rec === name ? '' : shortcutTools(name)}<button class="p fix${look}" data-do="record:${name}">${S.rec === name ? tr('keys.press') : keys ? esc(keys.label) : tr('keys.off')}</button></div>`;
}
const listed = (what, how) => `<div class="row listed"><span class="g wrap">${what}</span>${how}</div>`;
const listedKey = (what, keys) => listed(what, `<span class="caps">${keys.split(' + ').map(key => `<kbd>${key}</kbd>`).join('')}</span>`);
const keyCard = (title, rows) => `<div class="group-title">${title}</div><div class="card">${rows.join('')}</div>`;
const gestureCard = when => keyCard(tr('gesture.' + when), GESTURES[when].map(name => listed(tr(`gesture.${name}_does`), `<small>${tr('gesture.' + name)}</small>`)));
const noteKeys = () => Object.entries(NOTE_TOOLS).filter(([, [, letter]]) => letter).map(([name, [, letter]]) => listedKey(tr('notes.' + name), `Ctrl + ${letter.toUpperCase()}`));

const shortcutsSummary = () => cfg.keys ? esc(cfg.keys.label) : tr('keys.off');
SUB.keys = () => back(tr('keys.title')) + keyCard(tr('keys.anywhere'), SHORTCUT_NAMES.map(shortcutRow)) + `<div class="hint">${tr('keys.click_to_change')}</div>`
  + gestureCard('closed') + gestureCard('open')
  + keyCard(tr('keys.inside'), ISLAND_KEYS.map(([does, key]) => listedKey(tr(`keys.${does}_does`), key.startsWith('keys.') ? tr(key) : key)))
  + (tabOn('notes') ? keyCard(tr('keys.in_notes'), noteKeys()) : '');
