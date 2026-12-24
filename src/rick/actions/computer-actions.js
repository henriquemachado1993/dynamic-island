/* What Rick does to the computer, as the user reads it. Rust checks and does it (src-tauri/src/rick/actions), and sends
   the `facts`: { items: [{ name, folder, is_folder, files, bytes, is_counted }], to, is_new, name, windows, address }.
   `says` is [what, detail] and `rows` is one line for each file: [name, about, icon]. */

Object.assign(P, {
  file: '<path d="M6.500 3.500h7l4 4v13h-11z"/><path d="M13.500 3.500v4h4"/>', folder: '<path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>', window: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 9h17"/>',
  off: '<path d="M12 4v8M7.500 6.500a7.500 7.500 0 1 0 9 0"/>'
});

/* Rust and the AI call them by one name; Windows shows them in the language of the user */
const NAMED_FOLDERS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'Home'];
const folderText = spoken => { const [first, ...rest] = spoken.split('/'); return [NAMED_FOLDERS.includes(first) ? tr('rick.folder_' + first.toLowerCase()) : first, ...rest].join('/') };
const KILOBYTE = 1024;
const fileSize = bytes => bytes < KILOBYTE * KILOBYTE ? `${Math.max(1, Math.round(bytes / KILOBYTE))} KB` : bytes < GIGABYTE ? mb(bytes) : sizeText(bytes);
const fileRow = ({ name, folder, is_folder, files, bytes, is_counted }) => [name, [folderText(folder), is_folder && is_counted && tr('rick.files_inside', { n: files }), is_folder && !is_counted ? '' : fileSize(bytes)].filter(Boolean).join(' · '), is_folder ? 'folder' : 'file'];
const fileRows = facts => facts.items.map(fileRow);
const allNamed = ({ items }) => items.length === 1 ? items[0].name : tr('rick.n_items', { n: items.length });
const goesTo = ({ to, is_new }) => is_new ? tr('rick.to_new', { folder: folderText(to) }) : tr('rick.to', { folder: folderText(to) });
const manyWindows = ({ windows }) => windows > 1 ? tr('rick.n_windows', { n: windows }) : '';

const COMPUTER_ACTIONS = {
  'files.find': { level: 0 },
  'file.open': { level: 1, icon: 'file', says: (_, { items: [{ name, folder }] }) => [tr('rick.opens', { name }), folderText(folder)] },
  'folder.create': { level: 2, icon: 'folder', says: (_, { to }) => [tr('rick.makes_folder'), folderText(to)] },
  'file.create': { level: 2, icon: 'file', says: ({ text }, { to }) => [tr('rick.makes_file', { name: folderText(to) }), text] },
  'file.move': { level: 2, icon: 'folder', says: (_, facts) => [tr('rick.moves', { what: allNamed(facts) }), goesTo(facts)], rows: fileRows },
  'file.copy': { level: 2, icon: 'folder', says: (_, facts) => [tr('rick.copies', { what: allNamed(facts) }), goesTo(facts)], rows: fileRows },
  'file.rename': { level: 2, icon: 'file', says: (_, { items: [item], name }) => [tr('rick.renames', { name: item.name }), tr('rick.becomes', { what: name })] },
  'file.read': { level: 2, icon: 'file', says: (_, { items: [item] }) => [tr('rick.reads', { name: item.name }), [folderText(item.folder), tr('rick.text_goes', { ai: mindName(rickTalk.by) })].join('. ')] },
  'file.delete': { level: 3, icon: 'trash', says: (_, { items }) => [tr('rick.recycles', { n: items.length }), ''], rows: fileRows }
};
