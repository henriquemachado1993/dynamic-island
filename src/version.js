/* The app's version, from package.json, as the last line of the settings. */

let appVersion = '';
T_.app.getVersion().then(version => { appVersion = version; draw() });
const settingsRows = H.set;
H.set = () => settingsRows() + (S.sub || !appVersion ? '' : `<div class="hint">Dynamic Island ${esc(appVersion)}</div>`);
