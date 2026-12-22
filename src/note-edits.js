/* The changes the note editor makes to its text. Each one takes the text and what is selected, and returns what to
   put from `from` to `to`, and the selection that follows. */

const startOfLine = (text, at) => at ? text.lastIndexOf('\n', at - 1) + 1 : 0;
const endOfLine = (text, at) => { const end = text.indexOf('\n', at); return end < 0 ? text.length : end };
const linesOf = ({ text, start, end }) => { const from = startOfLine(text, start), to = endOfLine(text, end); return { from, to, lines: text.slice(from, to).split('\n') } };

/* nothing selected: the word the caret is in */
function wordAround({ text, start, end }) {
  if (start !== end) {
    const chosen = text.slice(start, end);
    return { start: start + chosen.search(/\S|$/), end: start + (chosen.trimEnd().length || end - start) };
  }
  const before = text.slice(0, start).match(/[\p{L}\p{N}]*$/u)[0], after = text.slice(start).match(/^[\p{L}\p{N}]*/u)[0];
  return before && after ? { start: start - before.length, end: end + after.length } : { start, end };
}
/* **bold**, *italic*, ~~crossed out~~ or `code`: puts the marks around, or takes them away */
function wrapSelection(state, mark) {
  const { text } = state, { start, end } = wordAround(state), size = mark.length;
  let around = 0;
  while (text[start - around - 1] === mark[0] && text[end + around] === mark[0]) around++;
  const isOn = mark === '*' ? around % 2 === 1 : around >= size;
  if (isOn) return { from: start - size, to: end + size, text: text.slice(start, end), start: start - size, end: end - size };
  return { from: start, to: end, text: mark + text.slice(start, end) + mark, start: start + size, end: end + size };
}

const LINE_MARK = /^(\s*)((?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|>\s?)?/;
const LINE_KINDS = {
  list: { is: mark => /^[-*+]\s+$/.test(mark), mark: () => '- ' },
  numbers: { is: mark => /^\d+[.)]\s+$/.test(mark), mark: i => `${i + 1}. ` },
  tasks: { is: mark => /\[[ xX]\]/.test(mark), mark: () => '- [ ] ' },
  quote: { is: mark => mark.startsWith('>'), mark: () => '> ' }
};
/* one line keeps its caret, several stay selected */
function replaceLines(state, change) {
  const { from, to, lines } = linesOf(state), text = lines.map(change).join('\n');
  const caret = Math.max(from, state.end + text.length - (to - from));
  return { from, to, text, start: state.start === state.end ? caret : from, end: state.start === state.end ? caret : from + text.length };
}
function markLines(state, kind) {
  const { is, mark } = LINE_KINDS[kind], { lines } = linesOf(state), isAlone = lines.length === 1;
  const counts = line => isAlone || !!line.trim(), markOf = line => line.match(LINE_MARK)[2] ?? '';
  const isOn = lines.filter(counts).every(line => is(markOf(line)));
  let n = 0;
  return replaceLines(state, line => counts(line) ? line.replace(LINE_MARK, (_, indent) => indent + (isOn ? '' : mark(n++))) : line);
}
/* text, title, smaller, smallest, and text again */
const cycleHeading = state => replaceLines({ ...state, start: state.end }, line => {
  const [mark, level = ''] = line.match(/^(#{1,6})\s+/) ?? [''];
  return (level.length >= 3 ? '' : '#'.repeat(level.length + 1) + ' ') + line.slice(mark.length);
});
const markCode = state => state.text.slice(state.start, state.end).includes('\n')
  ? replaceLines({ ...state }, (line, i, all) => (i ? '' : '```\n') + line + (i === all.length - 1 ? '\n```' : ''))
  : wrapSelection(state, '`');
function addLink({ text, start, end }) {
  const chosen = text.slice(start, end).trim(), isAddress = /^https?:\/\/\S+$/.test(chosen);
  const link = isAddress ? `[](${chosen})` : `[${chosen}](https://)`, caret = start + (isAddress || !chosen ? 1 : link.length - 1);
  return { from: start, to: end, text: link, start: caret, end: caret };
}

/* Enter inside a list starts its next item, and on an empty one ends the list */
function continueList({ text, start, end }) {
  if (start !== end) return null;
  const from = startOfLine(text, start), line = text.slice(from, endOfLine(text, start));
  const item = line.match(/^(\s*)([-*+]|\d+[.)])(\s+)(\[[ xX]\]\s+)?(.*)$/);
  if (!item || start - from < line.length - item[5].length) return null;
  const [, indent, mark, gap, task, content] = item;
  if (!content.trim()) return { from, to: from + line.length, text: '', start: from, end: from };
  const added = `\n${indent}${mark.replace(/\d+/, n => +n + 1)}${gap}${task ? '[ ] ' : ''}`;
  return { from: start, to: start, text: added, start: start + added.length, end: start + added.length };
}
/* Tab in a list puts the item inside the one above */
function indentList(state, isBack) {
  const { lines } = linesOf(state);
  if (!lines.every(line => LIST_ITEM.test(line) || !line.trim())) return null;
  return replaceLines(state, line => isBack ? line.replace(/^ {1,2}/, '') : '  ' + line);
}

const TASK_LINE = /^((?:\s|>)*(?:[-*+]|\d+[.)])\s+\[)([ xX])(?=\]\s)/;
/* ticks or clears the n-th task, counting as the page shows them: what is inside code is not one */
function tickTask(text, n) {
  let fence = '', seen = 0;
  return text.split('\n').map(line => {
    const mark = line.match(FENCE)?.[1];
    if (fence) { if (line.trim().startsWith(fence)) fence = ''; return line }
    if (mark) { fence = mark; return line }
    return TASK_LINE.test(line) && seen++ === n ? line.replace(TASK_LINE, (_, before, tick) => before + (tick === ' ' ? 'x' : ' ')) : line;
  }).join('\n');
}
