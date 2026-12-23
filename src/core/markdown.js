/* The Markdown agents and notes are written in, as HTML. Everything is escaped first, so nothing in it can become a tag of its own. */

const CODE_MARK = '\u0001';
function inlineMarkdown(text) {
  // Code and addresses are set aside, so their signs are not taken for formatting.
  const kept = [];
  const keep = html => `${CODE_MARK}${kept.push(html) - 1}${CODE_MARK}`;
  const link = address => keep(`<span class="link" title="${address}">`);
  return esc(text.replaceAll(CODE_MARK, ''))
    .replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_, ticks, code) => keep(`<code>${code.trim()}</code>`))
    // Each part starts where the one before cannot go on: otherwise a link never closed takes minutes to give up on.
    .replace(/!?\[([^\]]+)\]\(([^)\s]+)(?:\s[^)]*)?\)/g, (_, name, address) => `${link(address)}${name}</span>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s<\u0001]*[^\s<\u0001.,;:!?)])/g, (_, before, address) => `${before}${link(address)}${keep(address)}</span>`)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>')
    .replace(new RegExp(`${CODE_MARK}(\\d+)${CODE_MARK}`, 'g'), (_, i) => kept[i]);
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/, TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const startsBlock = (line, next) => !line.trim() || FENCE.test(line) || LIST_ITEM.test(line) || /^#{1,6}\s|^\s*>|^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || (line.includes('|') && TABLE_RULE.test(next ?? ''));

function takeFence(lines, at) {
  const [, mark, language] = lines[at].match(FENCE);
  let end = at + 1;
  while (end < lines.length && !lines[end].trim().startsWith(mark)) end++;
  return [`<pre class="code"${language ? ` title="${esc(language)}"` : ''}>${esc(lines.slice(at + 1, end).join('\n'))}</pre>`, end + 1];
}
function takeTable(lines, at) {
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => inlineMarkdown(cell.trim().replaceAll('\\|', '|')));
  let end = at + 2;
  while (end < lines.length && lines[end].includes('|')) end++;
  const row = (line, tag) => `<tr>${cells(line).map(cell => `<${tag}>${cell}</${tag}>`).join('')}</tr>`;
  return [`<div class="table"><table>${row(lines[at], 'th')}${lines.slice(at + 2, end).map(line => row(line, 'td')).join('')}</table></div>`, end];
}
/* items deeper than the first belong to the item above them */
function takeList(lines, at) {
  const depth = lines[at].match(LIST_ITEM)[1].length, textAt = depth + lines[at].match(LIST_ITEM)[2].length + 1, ordered = /\d/.test(lines[at].match(LIST_ITEM)[2]);
  const items = [];
  let i = at;
  while (i < lines.length) {
    const item = lines[i].match(LIST_ITEM);
    if (item && item[1].length <= depth) {
      if (item[1].length < depth || /\d/.test(item[2]) !== ordered) break;
      items.push([item[3]]);
    } else if (lines[i].trim() ? /^\s/.test(lines[i]) || !startsBlock(lines[i], lines[i + 1]) : /^\s+\S/.test(lines[i + 1] ?? '')) items.at(-1).push(lines[i].slice(Math.min(textAt, lines[i].search(/\S|$/))));
    else break;
    i++;
  }
  const start = ordered ? parseInt(lines[at].trim(), 10) : 1;
  const body = ([first, ...rest]) => {
    const [, tick, text] = first.match(/^\[([ xX])\]\s+(.*)$/) ?? [null, null, first], isDone = tick && tick !== ' ';
    const open = tick ? `<li class="task${isDone ? ' done' : ''}"><span class="tick" role="checkbox" aria-checked="${!!isDone}"></span>` : '<li>';
    return `${open}${inlineMarkdown(text)}${rest.length ? markdown(rest.join('\n')) : ''}</li>`;
  };
  return [ordered ? `<ol start="${start}">${items.map(body).join('')}</ol>` : `<ul>${items.map(body).join('')}</ul>`, i];
}
function takeQuote(lines, at) {
  let end = at;
  while (end < lines.length && /^\s*>/.test(lines[end])) end++;
  return [`<blockquote>${markdown(lines.slice(at, end).map(line => line.replace(/^\s*>\s?/, '')).join('\n'))}</blockquote>`, end];
}
function takeParagraph(lines, at) {
  let end = at + 1;
  while (end < lines.length && !startsBlock(lines[end], lines[end + 1])) end++;
  return [`<p>${inlineMarkdown(lines.slice(at, end).join('\n')).replaceAll('\n', '<br>')}</p>`, end];
}
function takeBlock(lines, at) {
  const line = lines[at], heading = line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
  if (FENCE.test(line)) return takeFence(lines, at);
  if (heading) return [`<h${heading[1].length}>${inlineMarkdown(heading[2])}</h${heading[1].length}>`, at + 1];
  if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return ['<hr>', at + 1];
  if (/^\s*>/.test(line)) return takeQuote(lines, at);
  if (LIST_ITEM.test(line)) return takeList(lines, at);
  if (line.includes('|') && TABLE_RULE.test(lines[at + 1] ?? '')) return takeTable(lines, at);
  return takeParagraph(lines, at);
}
function markdown(text) {
  const lines = text.replaceAll('\r', '').split('\n'), blocks = [];
  for (let at = 0; at < lines.length;) {
    if (!lines[at].trim()) { at++; continue }
    const [html, next] = takeBlock(lines, at);
    blocks.push(html); at = next;
  }
  return blocks.join('');
}
