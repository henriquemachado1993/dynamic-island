/* What changed, from the messages of the commits. Only what whoever uses the island would notice: `feat`, `fix` and `perf`. */

const SECTIONS = [['New', ['feat']], ['Fixed and improved', ['fix', 'perf']]];
const COMMIT = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/;
const sentence = text => text[0].toUpperCase() + text.slice(1);

function changesIn(commits) {
  const read = commits.map(line => line.match(COMMIT)).filter(Boolean).map(([, kind, text]) => ({ kind, text: sentence(text) }));
  // `git log` starts at the newest.
  return SECTIONS.map(([title, kinds]) => [title, read.filter(({ kind }) => kinds.includes(kind)).map(({ text }) => text).reverse()]).filter(([, changes]) => changes.length);
}
const INSTALLING = `## Installing

With **Look for new versions** on, the island tells you and updates itself. Otherwise, download the \`setup.exe\` below and run it over the one you have: settings and connections are kept.

The installer has no Windows certificate yet, so Windows may show "Windows protected your PC": choose **More info**, then **Run anyway**.`;

function releaseNotes({ commits, sha256 }) {
  const changes = changesIn(commits).map(([title, lines]) => `## ${title}\n\n${lines.map(line => `- ${line}`).join('\n')}`);
  return [...(changes.length ? changes : ['Small improvements.']), INSTALLING, `SHA-256 of the installer: \`${sha256}\``].join('\n\n') + '\n';
}
module.exports = { releaseNotes };
