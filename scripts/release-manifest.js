/* What the installed islands read to learn about a new version: latest.json, one of the files of the release. */

const REPOSITORY = 'https://github.com/henriquemachado1993/dynamic-island';
const installerName = version => `Dynamic Island_${version}_x64-setup.exe`;
/* GitHub writes a dot where the name of a file has a space */
const downloadAddress = version => `${REPOSITORY}/releases/download/v${version}/${installerName(version).replaceAll(' ', '.')}`;

/* the one of the newest release, where plugins.updater.endpoints points */
const manifestAddress = `${REPOSITORY}/releases/latest/download/latest.json`;

const releaseManifest = ({ version, signature, news = [], date = new Date() }) => ({
  version, pub_date: date.toISOString(), news,
  platforms: { 'windows-x86_64': { signature: signature.trim(), url: downloadAddress(version) } }
});
module.exports = { REPOSITORY, installerName, manifestAddress, downloadAddress, releaseManifest };
