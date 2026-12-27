/* The real island, apart from the user's own (try-island.js), with an answer made up for all it would ask of Windows:
   nothing of this computer is read or changed, nothing goes to the internet, and nobody's notes end in a public page. */

const { readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { openIsland, wait } = require('../try-island.js');

const OPENS_IN_MS = 2500;
async function openPage(exe) {
  const island = await openIsland({ exe, home: join(tmpdir(), 'island-pictures') }), { send, js, errors, close } = island;
  const picture = async area => (await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...area, scale: 1 } })).result.data;
  // Everything is made up before the interface starts, so it opens again.
  await send('Page.enable'); await send('Page.setBypassCSP', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(__dirname, 'made-up.js'), 'utf8') });
  await send('Page.reload'); await wait(OPENS_IN_MS);
  return { send, js, picture, errors, close };
}
module.exports = { openPage, wait };
