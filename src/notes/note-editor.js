/* One note: shown formatted, with its tasks to tick, and written in Markdown with a row of buttons and shortcuts. */

Object.assign(P, {
  heading: '<path d="M6 5v14M17 5v14M6 12h11"/>', bold: '<path d="M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z"/>', italic: '<path d="M10 5h7M7 19h7M14 5l-4 14"/>',
  strike: '<path d="M4 12h16M16.500 8a4 3.500 0 0 0-4.500-3c-2.500 0-4.500 1.300-4.500 3.500 0 1.500 1 2.700 3 3.500M7.500 16a4 3.500 0 0 0 4.500 3c2.500 0 4.500-1.300 4.500-3.500 0-.700-.200-1.300-.600-1.800"/>',
  list: '<path d="M9.500 6H20M9.500 12H20M9.500 18H20M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>', numbers: '<path d="M10.500 6H20M10.500 12H20M10.500 18H20M4 5l1.500-1v5M4 15h2.500L4 19h2.500"/>',
  tasks: '<path d="M11.500 7H20M11.500 17H20M3.500 7l1.800 1.800L8.500 5.500"/><circle cx="6" cy="17" r="2.500"/>', quote: '<path d="M5 5v14M9.500 8H19M9.500 12H19M9.500 16h6"/>',
  code: '<path d="M8.500 7l-5 5 5 5M15.500 7l5 5-5 5"/>', link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.300 1.300M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.300-1.300"/>'
});
/* name, what it does to the text, and its key with Ctrl */
const NOTE_TOOLS = {
  heading: [cycleHeading, ''], bold: [state => wrapSelection(state, '**'), 'b'], italic: [state => wrapSelection(state, '*'), 'i'], strike: [state => wrapSelection(state, '~~'), ''],
  tasks: [state => markLines(state, 'tasks'), ''], list: [state => markLines(state, 'list'), ''], numbers: [state => markLines(state, 'numbers'), ''],
  quote: [state => markLines(state, 'quote'), ''], code: [markCode, 'e'], link: [addLink, 'k']
};
const toolButton = name => { const [, shortcut] = NOTE_TOOLS[name]; return bt('notetool:' + name, name, tr('notes.' + name) + (shortcut ? ` (Ctrl+${shortcut.toUpperCase()})` : ''), 'n sm') };
const TOOL_GROUPS = [['heading', 'bold', 'italic', 'strike'], ['tasks', 'list', 'numbers'], ['quote', 'code', 'link']];
const noteTools = () => `<div class="note-tools">${TOOL_GROUPS.map(group => `<span>${group.map(toolButton).join('')}</span>`).join('')}</div>`;

/* tasks and links of a note answer to a click */
function readableNote({ text }) {
  let n = 0;
  return markdown(text)
    .replace(/<span class="tick"/g, tick => `${tick} tabindex="0" data-do="notetick:${n++}"`)
    .replace(/<span class="link" data-tip="([^"]*)"/g, (link, address) => /^https?:/.test(address) ? `${link} tabindex="0" data-do="notelink:${address}"` : link);
}
const noteHead = ({ pinned }) => `<div class="r note-head">${bt('leavenote', 'back', tr('notes.all'), 'n sm')}
  <div class="seg">${[[false, 'notes.read'], [true, 'notes.write']].map(([writing, name]) => `<button data-do="${writing ? 'writenote' : 'readnote'}" aria-pressed="${isWriting === writing}">${tr(name)}</button>`).join('')}</div>
  <span class="note-acts">${bt('pinnote', 'pin', tr(pinned ? 'clip.unpin' : 'clip.pin'), `sm ${pinned ? 'lit' : 'n'}`)}${bt('copynote', 'copy', tr('notes.copy'), 'n sm')}${bt('dropnote', 'trash', tr('notes.delete'), 'n sm')}</span></div>`;
const notePage = note => noteHead(note) + (isWriting
  ? noteTools() + `<textarea class="field note-text" data-text="note" placeholder="${tr('notes.placeholder')}" aria-label="${tr('tab.notes')}">${esc(note.text)}</textarea>`
  : `<div class="note-read said-text" data-do="writenote">${readableNote(note) || `<p class="hint">${tr('notes.blank')}</p>`}</div>`);

/* ---------- writing ---------- */
/* typed in through the browser, so Ctrl+Z takes it back */
function applyEdit(field, edit) {
  if (!edit) return false;
  field.setSelectionRange(edit.from, edit.to);
  if (edit.text) document.execCommand('insertText', false, edit.text); else if (edit.from < edit.to) document.execCommand('delete');
  field.setSelectionRange(edit.start, edit.end);
  return true;
}
const editState = field => ({ text: field.value, start: field.selectionStart, end: field.selectionEnd });
document.addEventListener('input', e => {
  if (e.target.dataset.text !== 'note') return;
  notes.put({ ...notes.find(openNote), text: e.target.value, writtenAt: Date.now() });
  // The field already shows this: rebuilding it would lose the caret and what Ctrl+Z knows.
  html = V[key()]();
});
document.addEventListener('keydown', e => {
  if (e.target.dataset?.text !== 'note' || e.isComposing) return;
  const field = e.target, state = editState(field), tool = e.ctrlKey && !e.altKey && !e.shiftKey && Object.values(NOTE_TOOLS).find(([, shortcut]) => shortcut && shortcut === e.key.toLowerCase());
  const edit = tool ? tool[0](state) : e.key === 'Enter' && !e.shiftKey && !e.ctrlKey ? continueList(state) : e.key === 'Tab' ? indentList(state, e.shiftKey) : null;
  if (applyEdit(field, edit)) e.preventDefault();
});
// The buttons leave the caret where it is.
document.addEventListener('mousedown', e => { if (e.target.closest('.note-tools')) e.preventDefault() });

Object.assign(A, {
  readnote() { isWriting = false }, writenote() { isWriting = true; typeIn('note') },
  async notetool(name) { const field = await typeIn('note'); applyEdit(field, NOTE_TOOLS[name][0](editState(field))) },
  notetick(n) { const note = notes.find(openNote); notes.put({ ...note, text: tickTask(note.text, +n), writtenAt: Date.now() }) },
  notelink(address) { invoke('open_link', { address }) },
  pinnote() { const note = notes.find(openNote); notes.put({ ...note, pinned: !note.pinned }) },
  async copynote() { const { text } = notes.find(openNote), done = await invoke('copy_text', { text }) !== undefined; if (done) flash('copied', 1600, { text: noteTitle({ text }).slice(0, 80) }) },
  dropnote() {
    const note = notes.find(openNote);
    leaveNote();
    if (!note.text.trim()) return;
    notes.remove(note.id);
    offerUndo('notes', tr('notes.deleted', { name: esc(noteTitle(note)) }), () => notes.put(note));
  }
});
