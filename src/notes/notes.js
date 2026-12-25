/* Notes: the list, with search, the pinned ones first and the rest by day. One note open is note-editor.js. */

Object.assign(P, {
  pencil: '<path d="M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500zM13.500 7l3.500 3.500"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'
});
const notes = collection('notebook');
/* there used to be a single note */
if (localStorage.notes?.trim()) notes.add({ text: localStorage.notes, writtenAt: Date.now(), pinned: false });
delete localStorage.notes;

let openNote = '', noteQuery = '', isWriting = false;

/* a line without its Markdown */
const bareLine = line => line.replace(/^\s*(?:#{1,6}\s+|>\s?|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)+/, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(^|[^\w*])\*(?=\S)([^*]*[^\s*])\*(?![\w*])/g, '$1$2').replace(/\*\*|~~|`+|^\s*[-*_|:\s]{3,}$/g, '').trim();
const noteLines = ({ text }) => text.split('\n').map(bareLine).filter(Boolean);
const noteTitle = note => noteLines(note)[0] ?? tr('notes.untitled');

const DAY_MS = 86400000;
const startOfDay = time => new Date(time).setHours(0, 0, 0, 0);
const daysAgo = (time, today = Date.now()) => Math.round((startOfDay(today) - startOfDay(time)) / DAY_MS);
function noteGroup({ pinned, writtenAt }) {
  const days = daysAgo(writtenAt);
  return pinned ? 'pinned' : days < 1 ? 'today' : days < 2 ? 'yesterday' : days <= 30 ? 'month' : 'older';
}
const GROUP_TEXTS = { pinned: 'notes.pinned', today: 'notes.today', yesterday: 'notes.yesterday', month: 'notes.month', older: 'notes.older' };
/* only what the title of the group does not say already */
function noteTime({ writtenAt, pinned }) {
  const date = new Date(writtenAt), days = daysAgo(writtenAt), isThisYear = date.getFullYear() === new Date().getFullYear();
  if (days < (pinned ? 1 : 2)) return dateText(date, { hour: '2-digit', minute: '2-digit' });
  return dateText(date, { day: '2-digit', month: '2-digit', ...(isThisYear ? {} : { year: '2-digit' }) });
}
const noteRow = note => `<button class="note-row" data-do="note:${esc(note.id)}"><b>${esc(noteTitle(note))}</b><small>${[noteTime(note), esc(noteLines(note)[1] ?? '')].filter(Boolean).join(' · ')}</small></button>`;

function noteList() {
  const wanted = plain(noteQuery.trim()), all = notes.all();
  const found = all.filter(({ text }) => plain(text).includes(wanted)).sort((a, b) => b.writtenAt - a.writtenAt);
  if (!found.length) return `<div class="zone">${tr(all.length ? 'notes.none_found' : 'notes.empty')}</div>`;
  return Object.entries(GROUP_TEXTS).map(([group, title]) => {
    const rows = found.filter(note => noteGroup(note) === group);
    return rows.length ? `<div class="group-title">${tr(title)}</div><div class="card notes-card">${rows.map(noteRow).join('')}</div>` : '';
  }).join('');
}
const notesPage = () => `<div class="r search-line"><input class="field" data-text="notesearch" placeholder="${tr('notes.search')}" value="${esc(noteQuery)}" autocomplete="off" aria-label="${tr('notes.search')}">${bt('newnote', 'plus', tr('notes.new'), 'lit')}</div>
  ${undoRow('notes')}<div class="found">${noteList()}</div>`;
H.notes = () => notes.find(openNote) ? notePage(notes.find(openNote)) : notesPage();

function leaveNote() {
  const note = notes.find(openNote);
  if (!note) return false;
  if (!note.text.trim()) notes.remove(note.id);
  openNote = ''; isWriting = false;
  return true;
}
LEAVE_PAGE.notes = leaveNote;
PAGE_INSIDE.notes = () => openNote && `${openNote}/${isWriting}`;
document.addEventListener('input', e => {
  if (e.target.dataset.text !== 'notesearch') return;
  noteQuery = e.target.value;
  view.querySelector('.found').innerHTML = noteList();
  // The page already shows this, so leaving the field must not rebuild it under the pointer.
  html = V[key()]();
});
Object.assign(A, {
  note(id) { openNote = id; isWriting = false; undoing = null },
  newnote() { openNote = notes.add({ text: '', writtenAt: Date.now(), pinned: false }).id; isWriting = true; undoing = null; typeIn('note') },
  leavenote() { leaveNote() }
});
