/* The app's version, from package.json, as the last line of the general settings. */

let appVersion = '';
T_.app.getVersion().then(version => { appVersion = version; draw() });
const versionRow = () => appVersion ? `<div class="hint">Dynamic Island ${esc(appVersion)}</div>` : '';
