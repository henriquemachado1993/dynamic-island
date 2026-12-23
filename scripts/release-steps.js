/* The programs a release runs, and the checks before and after it. */

const { spawnSync } = require('node:child_process');
const { closeSync, existsSync, openSync, readFileSync } = require('node:fs');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { Stopped } = require('./release-version.js');

const ROOT = join(__dirname, '..'), PROGRAM = join(ROOT, 'src-tauri/target/release/dynamic-island.exe');
const KEY = process.env.TAURI_SIGNING_PRIVATE_KEY ?? join(homedir(), '.tauri', 'dynamic-island.key');
const readJson = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const stop = reason => { throw new Stopped(reason) };

function run(program, args, { quiet = true, ...more } = {}) {
  const { status, stdout, stderr, error } = spawnSync(program, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit', ...more });
  return { ok: !error && status === 0, said: (stdout ?? '').trim(), complained: (stderr || error?.message || '').trim() };
}
/* npm and npx are scripts on Windows, which only the shell starts */
const runScript = (line, more) => run(line, [], { shell: true, ...more });
function git(...args) {
  const { ok, said, complained } = run('git', args);
  return ok ? said : stop(`git ${args[0]} failed: ${complained}`);
}

/* ---------- before ---------- */
function isInUse(path) {
  if (!existsSync(path)) return false;
  try { closeSync(openSync(path, 'r+')); return false } catch { return true }
}
function checkComputer() {
  if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !existsSync(KEY)) stop(`The signing key is not at ${KEY}. See "Publishing a version" in the README.`);
  // Without it, the version would go out unable to ever update itself.
  if (!readJson('src-tauri/tauri.conf.json').plugins.updater.pubkey) stop('plugins.updater.pubkey is empty in src-tauri/tauri.conf.json.');
  if (isInUse(PROGRAM)) stop(`Close the island first: ${PROGRAM} is open.`);
  if (!run('gh', ['auth', 'status']).ok) stop('Sign in to GitHub first: gh auth login');
}
function checkRepository() {
  if (git('status', '--porcelain')) stop('There are changes not committed. Commit them first: the release is made of what is in git.');
  if (git('branch', '--show-current') !== 'main') stop('Releases come out of main.');
  git('fetch', '--quiet', '--tags', 'origin');
  if (git('rev-list', '--count', 'HEAD..origin/main') !== '0') stop('GitHub has commits that are not here. Run git pull first.');
}
const isPublished = version => !!git('ls-remote', '--tags', 'origin', `refs/tags/v${version}`);
/* the version before this one; none when it is the first */
const lastTag = () => run('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*']).said;
const commitsSince = tag => git('log', '--format=%s', tag ? `${tag}..HEAD` : 'HEAD').split('\n').filter(Boolean);

/* ---------- making ---------- */
function test() {
  const suites = [['interface', () => runScript('npm test')], ['Rust', () => run('cargo', ['test'], { cwd: join(ROOT, 'src-tauri') })]];
  for (const [name, start] of suites) {
    const { ok, said, complained } = start();
    if (!ok) stop(`The ${name} tests failed:\n\n${[said, complained].join('\n').slice(-4000)}`);
  }
}
function build() {
  const { ok } = runScript('npx tauri build --config src-tauri/release.conf.json', { quiet: false, env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: KEY } });
  if (!ok) stop('The build failed.');
}

/* ---------- after ---------- */
const pause = ms => new Promise(done => setTimeout(done, ms));
/* GitHub may take some seconds to show a new release to everyone */
async function download(address, { tries = 5, wait = 4000 } = {}) {
  for (let left = tries; left > 0; left--) {
    const answer = await fetch(address, { cache: 'no-store' }).catch(() => null);
    if (answer?.ok) return Buffer.from(await answer.arrayBuffer());
    if (left > 1) await pause(wait);
  }
  return null;
}
module.exports = { ROOT, stop, readJson, run, runScript, git, checkComputer, checkRepository, isPublished, lastTag, commitsSince, test, build, download };
