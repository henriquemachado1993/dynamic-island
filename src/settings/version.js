/* The app's version, from package.json. */

let appVersion = '';
T_.app.getVersion().then(version => { appVersion = version; tellUpdated(version); draw() });
