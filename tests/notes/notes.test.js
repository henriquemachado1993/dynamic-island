const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const esc = text => String(text).replace(/[&<>"']/g, sign => `&#${sign.charCodeAt()};`);
function load(localStorage = {}) {
  const known = {
    localStorage, esc, A: {}, P: {}, H: {}, V: {}, S: {}, PAGE_INSIDE: {}, tr: String, I: String, bt: act => `<button data-do="${act}">`, crypto: globalThis.crypto, flash() {}, invoke: async () => {}, view: { querySelector: () => null },
    load: (name, usual) => localStorage[name] ? JSON.parse(localStorage[name]) : usual, store: (name, value) => { localStorage[name] = JSON.stringify(value) },
    document: { addEventListener() {} }, dateText: () => 'date', plain: text => text.toLowerCase()
  };
  return { ...known, ...loadScripts(['records.js', 'markdown.js', 'note-edits.js', 'notes.js', 'note-editor.js'], known, ['notes', 'wrapSelection', 'markLines', 'cycleHeading', 'continueList', 'indentList', 'tickTask', 'addLink', 'markCode', 'noteTitle', 'noteList', 'readableNote', 'LEAVE_PAGE']) };
}
const page = load();
/* "a [b] c" is a text with b selected; "a | c" has only the caret */
function state(drawn) {
  const start = drawn.search(/[⟦|]/), text = drawn.replace(/[⟦⟧|]/g, '');
  return { text, start, end: drawn.includes('⟧') ? drawn.indexOf('⟧') - 1 : start };
}
function after(drawn, edit) {
  const { text } = state(drawn), whole = text.slice(0, edit.from) + edit.text + text.slice(edit.to);
  return edit.start === edit.end ? whole.slice(0, edit.start) + '|' + whole.slice(edit.start) : whole.slice(0, edit.start) + '⟦' + whole.slice(edit.start, edit.end) + '⟧' + whole.slice(edit.end);
}
const edits = (change, ...cases) => cases.forEach(([before, expected]) => assert.equal(after(before, change(state(before))), expected));

test('marks go around the selection or the word, and come off again', () => {
  edits(at => page.wrapSelection(at, '**'), ['a ⟦b⟧ c', 'a **⟦b⟧** c'], ['a **⟦b⟧** c', 'a ⟦b⟧ c'], ['pão que|ijo', 'pão **⟦queijo⟧**'], ['a | c', 'a **|** c'], ['⟦b ⟧c', '**⟦b⟧** c']);
  edits(at => page.wrapSelection(at, '*'), ['**⟦b⟧**', '***⟦b⟧***'], ['***⟦b⟧***', '**⟦b⟧**']);
});

test('lines become lists, tasks and quotes, change from one to another, and go back', () => {
  edits(at => page.markLines(at, 'list'), ['a|', '- a|'], ['- a|', 'a|'], ['- [ ] a|', '- a|'], ['x\n⟦a\n\nb⟧', 'x\n⟦- a\n\n- b⟧']);
  edits(at => page.markLines(at, 'numbers'), ['⟦- a\n- b⟧', '⟦1. a\n2. b⟧']);
  edits(at => page.markLines(at, 'tasks'), ['|', '- [ ] |'], ['  - a|', '  - [ ] a|']);
  edits(at => page.markLines(at, 'quote'), ['a|', '> a|'], ['> a|', 'a|']);
  edits(page.cycleHeading, ['a|', '# a|'], ['## a|', '### a|'], ['### a|', 'a|']);
});

test('enter goes on with a list and ends it on an empty item', () => {
  edits(page.continueList, ['- a|', '- a\n- |'], ['9. a|b', '9. a\n10. |b'], ['  - [x] a|', '  - [x] a\n  - [ ] |'], ['- a\n- |', '- a\n|']);
  for (const plain of ['a|', '|- a', '-|']) assert.equal(page.continueList(state(plain)), null);
});

test('tab moves list items only', () => {
  edits(at => page.indentList(at, false), ['- a\n- b|', '- a\n  - b|']);
  edits(at => page.indentList(at, true), ['  - b|', '- b|'], ['- b|', '- b|']);
  assert.equal(page.indentList(state('a|'), false), null);
});

test('links and code', () => {
  edits(page.addLink, ['see ⟦this⟧', 'see [this](https://|)'], ['⟦https://a.b⟧', '[|](https://a.b)'], ['|', '[|](https://)']);
  edits(page.markCode, ['⟦a⟧', '`⟦a⟧`'], ['⟦a\nb⟧', '⟦```\na\nb\n```⟧']);
});

test('the task that is ticked is the one clicked', () => {
  const text = '- [ ] a\n```\n- [ ] code\n```\n> - [ ] b\n1. [x] c';
  assert.equal(page.readableNote({ text }).match(/notetick/g).length, 3);
  assert.equal(page.tickTask(text, 1), text.replace('[ ] b', '[x] b'));
  assert.equal(page.tickTask(text, 2), text.replace('[x] c', '[ ] c'));
});

test('only web addresses of a note can be clicked', () => {
  const html = page.readableNote({ text: '[a](https://x.y/*b*) file:///c [c](file:///c) https://z.w/k?a=1&b=2.' });
  assert.deepEqual(html.match(/notelink:[^"]*/g), ['notelink:https://x.y/*b*', 'notelink:https://z.w/k?a=1&#38;b=2']);
});

test('the old single note becomes the first one, once', () => {
  const localStorage = { notes: '# Mercado\n- [ ] leite' }, { notes, noteTitle } = load(localStorage);
  assert.equal(noteTitle(notes.all()[0]), 'Mercado');
  assert.equal(localStorage.notes, undefined);
  assert.equal(load(localStorage).notes.all().length, 1);
});

test('a blank note is not kept, and a deleted one can come back', () => {
  const { A, notes, LEAVE_PAGE, H } = load();
  A.newnote(); LEAVE_PAGE.notes();
  assert.equal(notes.all().length, 0);
  const { id } = notes.add({ text: '<b>x</b>', writtenAt: Date.now() });
  A.note(id); A.dropnote();
  assert.equal(notes.all().length, 0);
  assert.ok(!H.notes().includes('<b>x'));
  A.undo();
  assert.equal(notes.find(id).text, '<b>x</b>');
});
