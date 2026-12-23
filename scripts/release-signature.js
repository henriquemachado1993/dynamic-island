/* Checks an installer the way the installed islands will: with the public key, and for the version announced.
   The format is minisign's: a line of comment, then the key's number with the signature, in base64. */

const { createHash, createPublicKey, verify } = require('node:crypto');

const ED25519_KEY = Buffer.from('302a300506032b6570032100', 'hex');
const linesOf = base64 => Buffer.from(base64, 'base64').toString('utf8').split(/\r?\n/);
const keyNumber = bytes => bytes.subarray(2, 10);

/* nothing when it is right, or what is wrong */
function signatureProblem({ installer, manifest, publicKey, version }) {
  if (manifest.version !== version) return `latest.json announces ${manifest.version}`;
  const keyBytes = Buffer.from(linesOf(publicKey)[1] ?? '', 'base64');
  const [, signed = '', comment = '', signedComment = ''] = linesOf(manifest.platforms['windows-x86_64'].signature);
  const bytes = Buffer.from(signed, 'base64'), signature = bytes.subarray(10), said = comment.replace(/^trusted comment: /, '');
  if (keyBytes.length !== 42 || bytes.length !== 74) return 'the key or the signature cannot be read';
  if (!keyNumber(bytes).equals(keyNumber(keyBytes))) return 'it was signed with another key';
  const key = createPublicKey({ key: Buffer.concat([ED25519_KEY, keyBytes.subarray(10)]), format: 'der', type: 'spki' });
  if (!verify(null, createHash('blake2b512').update(installer).digest(), key, signature)) return 'the signature is not of this file';
  if (!verify(null, Buffer.concat([signature, Buffer.from(said)]), key, Buffer.from(signedComment, 'base64'))) return 'the signed comment was changed';
  return said.split('\t').includes(`version:${version}`) ? '' : `it was not signed for ${version}`;
}
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
module.exports = { signatureProblem, sha256 };
