/* Which version comes next. */

/* something for whoever runs it to solve, told without the lines of the program */
class Stopped extends Error {}

const parts = version => version.split('.').map(Number);
const isVersion = text => /^\d+\.\d+\.\d+$/.test(text);
function compareVersions(a, b) {
  const [left, right] = [parts(a), parts(b)], at = left.findIndex((number, i) => number !== right[i]);
  return at < 0 ? 0 : left[at] - right[at];
}
/* `asked` is a version, or which part of the current one goes up; nothing means the current one, not published yet */
function nextVersion(current, asked = current) {
  const [major, minor, patch] = parts(current);
  const steps = { major: `${major + 1}.0.0`, minor: `${major}.${minor + 1}.0`, patch: `${major}.${minor}.${patch + 1}` };
  const version = steps[asked] ?? asked;
  if (!isVersion(version)) throw new Stopped(`"${asked}" is not a version. Use a number such as ${steps.patch}, or patch, minor or major.`);
  if (compareVersions(version, current) < 0) throw new Stopped(`${version} is older than the current ${current}.`);
  return version;
}
module.exports = { Stopped, compareVersions, nextVersion };
