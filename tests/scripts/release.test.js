const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { NEWS_FILE, newsFor, newsIn, newsToSend } = require('../../scripts/release-news.js');
const { releaseNotes } = require('../../scripts/release-notes.js');
const { signatureProblem } = require('../../scripts/release-signature.js');
const { compareVersions, nextVersion } = require('../../scripts/release-version.js');

test('the next version is a number or a part that goes up, and never an older one', () => {
  assert.deepEqual(['patch', 'minor', 'major', '0.3.10', undefined].map(asked => nextVersion('0.3.9', asked)), ['0.3.10', '0.4.0', '1.0.0', '0.3.10', '0.3.9']);
  for (const wrong of ['0.3.8', 'v0.4.0', '0.4', 'next']) assert.throws(() => nextVersion('0.3.9', wrong));
  assert.ok(compareVersions('0.10.0', '0.9.9') > 0);
});

test('the text has what people notice, oldest first, and leaves the rest out', () => {
  const notes = releaseNotes({ sha256: 'abc', commits: ['chore: release 0.4.0', 'fix(place): stick to the right', 'docs: explain', 'feat: change the output', 'feat!: update itself'] });
  assert.match(notes, /## New\n\n- Update itself\n- Change the output\n\n## Fixed and improved\n\n- Stick to the right\n\n## Installing/);
  assert.doesNotMatch(notes, /explain|release 0\.4\.0/);
  assert.match(notes, /`abc`/);
  assert.match(releaseNotes({ sha256: '', commits: ['docs: x'] }), /^Small improvements\./);
});

/* a key and a signature as the Tauri CLI writes them */
function keyPair(number) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519'), id = Buffer.alloc(8, number), base64 = (...bytes) => Buffer.concat(bytes).toString('base64');
  const wrap = lines => Buffer.from(lines.join('\n') + '\n').toString('base64');
  return {
    publicKey: wrap(['untrusted comment: public key', base64(Buffer.from('Ed'), id, publicKey.export({ format: 'der', type: 'spki' }).subarray(-32))]),
    signs(file, version) {
      const signature = sign(null, createHash('blake2b512').update(file).digest(), privateKey), said = `timestamp:1\tfile:setup.exe\tversion:${version}`;
      return wrap(['untrusted comment: signature', base64(Buffer.from('ED'), id, signature), 'trusted comment: ' + said, base64(sign(null, Buffer.concat([signature, Buffer.from(said)]), privateKey))]);
    }
  };
}
test('an installer the islands would refuse is never published', () => {
  const mine = keyPair(1), installer = Buffer.from('setup'), problem = (signature, given = {}) => signatureProblem({ installer, version: '0.4.0', publicKey: mine.publicKey, manifest: { version: '0.4.0', platforms: { 'windows-x86_64': { signature } } }, ...given });
  assert.equal(problem(mine.signs(installer, '0.4.0')), '');
  assert.match(problem(mine.signs(installer, '0.4.0'), { installer: Buffer.from('other') }), /not of this file/);
  assert.match(problem(keyPair(2).signs(installer, '0.4.0')), /another key/);
  assert.match(problem(keyPair(1).signs(installer, '0.4.0')), /not of this file/);
  assert.match(problem(mine.signs(installer, '0.3.0')), /not signed for 0\.4\.0/);
  assert.match(problem(mine.signs(installer, '0.4.0'), { version: '0.5.0' }), /announces 0\.4\.0/);
  assert.match(problem('nothing'), /cannot be read/);
});

test('no version goes out without saying what is new, and the date is of the day it went out', () => {
  const write = (version, date, fixed = "'a'") => `{ version: '${version}', date: '${date}', pt: { news: [], fixed: [${fixed}] }, en: { news: [], fixed: [${fixed}] } }`, file = (...all) => `const VERSION_NEWS = [${all.join(', ')}];\n`;
  const before = file(write('next', ''), write('0.4.0', '2026-12-01')), day = new Date(2027, 0, 5), after = newsFor(before, '0.5.0', day);
  assert.deepEqual(newsIn(after).map(({ version, date }) => version + ' ' + date), ['0.5.0 2027-01-05', '0.4.0 2026-12-01']);
  // Running it again after it stopped halfway changes nothing.
  assert.equal(newsFor(after, '0.5.0', new Date()), after);
  assert.throws(() => newsFor(after, '0.6.0', day), /what is new in 0\.6\.0/);
  assert.throws(() => newsFor(file(write('next', '', '')), '0.6.0', day), /what is new/);
  assert.deepEqual(newsToSend(before).map(({ version }) => version), ['0.4.0']);
  assert.ok(newsToSend(require('node:fs').readFileSync(NEWS_FILE, 'utf8')).length);
});

test('what waits for the next version is written so that the release can number it', () => {
  const written = require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', NEWS_FILE), 'utf8');
  if (newsIn(written)[0].version !== 'next') return;
  assert.equal(newsIn(newsFor(written, '99.0.0'))[0].version, '99.0.0');
});
