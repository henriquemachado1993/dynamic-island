/* Publishes a version, from the tests to the check of what went online:

     npm run release -- 0.4.0      or patch, minor, major; with nothing, the version in package.json

   Nothing leaves this computer before the question, and until then giving up puts the version back. */

const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline/promises');
const { REPOSITORY, installerName, manifestAddress, releaseManifest } = require('./release-manifest.js');
const { NEWS_FILE, newsFor, newsToSend } = require('./release-news.js');
const { releaseNotes } = require('./release-notes.js');
const { sha256, signatureProblem } = require('./release-signature.js');
const { Stopped, nextVersion } = require('./release-version.js');
const steps = require('./release-steps.js');

const { ROOT, stop, git } = steps;
const OUTPUT = join(ROOT, 'src-tauri/target/release/bundle/nsis');
const VERSION_FILES = ['package.json', 'package-lock.json', NEWS_FILE];
const say = text => console.log(`\n> ${text}`);

let versionChanged = false;
function setVersion(version) {
  const written = readFileSync(join(ROOT, NEWS_FILE), 'utf8');
  let news;
  try { news = newsFor(written, version) } catch (error) { stop(error.message) }
  if (news !== written) { versionChanged = true; writeFileSync(join(ROOT, NEWS_FILE), news) }
  if (steps.readJson('package.json').version === version) return;
  versionChanged = true;
  if (!steps.runScript(`npm version ${version} --no-git-tag-version`).ok) stop('npm could not change the version.');
}
/* also when it is interrupted */
process.on('exit', () => {
  if (!versionChanged) return;
  steps.run('git', ['checkout', '--', ...VERSION_FILES]);
  console.log('The version was put back. Nothing was published.');
});
process.on('SIGINT', () => process.exit(130));

function gather(version) {
  const installerPath = join(OUTPUT, installerName(version)), manifestPath = join(OUTPUT, 'latest.json'), notesPath = join(OUTPUT, 'notes.md');
  const installer = readFileSync(installerPath), manifest = releaseManifest({ version, signature: readFileSync(installerPath + '.sig', 'utf8'), news: newsToSend(readFileSync(join(ROOT, NEWS_FILE), 'utf8')) });
  const problem = signatureProblem({ installer, manifest, version, publicKey: steps.readJson('src-tauri/tauri.conf.json').plugins.updater.pubkey });
  if (problem) stop(`The installer would be refused by the islands: ${problem}.`);
  const notes = releaseNotes({ commits: steps.commitsSince(steps.lastTag()), sha256: sha256(installer) });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(notesPath, notes);
  return { installer, installerPath, manifest, manifestPath, notes, notesPath };
}
async function confirms(question) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // The end of the input, or Ctrl+C, is a no.
  const closed = new Promise(done => terminal.once('close', () => done('')));
  const answer = await Promise.race([terminal.question(question), closed]);
  terminal.close();
  return /^(y|yes|s|sim)$/i.test(answer.trim());
}
function publish(version, { installerPath, manifestPath, notesPath }) {
  if (versionChanged) {
    git('commit', '--quiet', '-m', `chore: release ${version}`, '--', ...VERSION_FILES);
    versionChanged = false;
  }
  // From here on, running it again without a version goes on from where it stopped.
  git('push', '--quiet', 'origin', 'main');
  const files = [`${installerPath}#${installerName(version)}`, manifestPath];
  const { ok, complained } = steps.run('gh', ['release', 'create', `v${version}`, ...files, '--repo', REPOSITORY, '--target', git('rev-parse', 'HEAD'), '--title', `Dynamic Island ${version}`, '--notes-file', notesPath, '--latest']);
  if (!ok) stop(`GitHub did not take the release: ${complained}\nThe commits were sent. To try again: npm run release`);
}
async function checkOnline(version, { installer, manifest }) {
  const announced = JSON.parse(await steps.download(manifestAddress) ?? '{}');
  const online = announced.version === version && await steps.download(manifest.platforms['windows-x86_64'].url);
  if (!online || !online.equals(installer)) stop(`${version} was published, but what is online is not what was made here. Look at ${REPOSITORY}/releases`);
}

async function release(asked) {
  const version = nextVersion(steps.readJson('package.json').version, asked);
  say(`Checking what ${version} needs`);
  steps.checkComputer(); steps.checkRepository();
  if (steps.isPublished(version)) stop(`${version} is already published. Choose the next one, such as: npm run release -- patch`);
  setVersion(version);
  say('Running the tests');
  steps.test();
  say("Building. It asks for the key's password");
  steps.build();
  const made = gather(version);
  say(`Ready: ${installerName(version)}, ${(made.installer.length / 1048576).toFixed(1)} MB, with the right signature. The release will say:\n\n${made.notes}`);
  if (!await confirms(`Publish ${version} on GitHub? (y/n) `)) return console.log('Not published.');
  publish(version, made);
  say('Checking what is online');
  await checkOnline(version, made);
  say(`Published: ${REPOSITORY}/releases/tag/v${version}`);
}

release(process.argv[2]).then(() => process.exit(0), error => {
  console.error(`\n${error instanceof Stopped || !error.stack ? error.message : error.stack}`);
  process.exit(1);
});
