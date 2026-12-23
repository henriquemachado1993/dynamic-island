/* Builds the signed installer and latest.json for the version in package.json: `npm run release`.
   It publishes nothing: at the end it says the command that does. */

const { spawnSync } = require('node:child_process');
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { installerName, releaseManifest } = require('./release-manifest.js');

const ROOT = join(__dirname, '..');
const KEY = process.env.TAURI_SIGNING_PRIVATE_KEY ?? join(homedir(), '.tauri', 'dynamic-island.key');
const readJson = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));

function stop(reason) { console.error(reason); process.exit(1) }
function checkKey() {
  if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !existsSync(KEY)) stop(`The signing key is not at ${KEY}. See "Publishing a version" in the README.`);
  // Without it, the version would go out unable to ever update itself.
  if (!readJson('src-tauri/tauri.conf.json').plugins.updater.pubkey) stop('plugins.updater.pubkey is empty in src-tauri/tauri.conf.json.');
}
function build() {
  const { status } = spawnSync('npx tauri build --config src-tauri/release.conf.json', { cwd: ROOT, shell: true, stdio: 'inherit', env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: KEY } });
  if (status !== 0) stop('The build failed.');
}

checkKey();
const { version } = readJson('package.json'), folder = join(ROOT, 'src-tauri/target/release/bundle/nsis');
build();
const installer = join(folder, installerName(version)), manifest = join(folder, 'latest.json');
writeFileSync(manifest, JSON.stringify(releaseManifest({ version, signature: readFileSync(installer + '.sig', 'utf8') }), null, 2) + '\n');
console.log(`\nReady. Push the commits, then publish both files:\n\ngh release create v${version} "${installer}" "${manifest}" --title "Dynamic Island ${version}" --generate-notes`);
