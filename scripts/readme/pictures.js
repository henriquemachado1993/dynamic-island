/* Takes the pictures of the README again, with the island as it is now: node scripts/readme/pictures.js [name ...]
   It needs the test copy, which opens beside the island in use:
   npx tauri build --debug --no-bundle --config <file with {"identifier":"dev.ilha.teste"}> */

const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { openPage, wait } = require('./page.js');
const { PREPARED, SCENES, SETTLES_LATER } = require('./scenes.js');

const ISLAND = join(__dirname, '../../src-tauri/target/debug/dynamic-island.exe');
const IMAGES = join(__dirname, '../../docs/images'), WIDTH = 1200, SHARPNESS = 1.5, ISLAND_SHARPNESS = 2, SETTLES_MS = 1300;
/* by file: how large the islands are, and what is in each column or row */
const across = (...inside) => ({ way: 'row', inside }), down = (...inside) => ({ way: 'column', inside });
const PICTURES = {
  overview: [1, down(across('idle', 'music', 'timer', 'checking', 'working'), across('player', 'now'))],
  reminders: [0.95, across(down('urgent', 'reminders'), 'note')],
  system: [0.95, across(down('stick', 'summary', 'internet'), down('devices', 'footprint'))],
  weather: [0.72, across(down('rain', 'weather'), 'forecast')],
  settings: [0.92, across(down('welcome', 'categories'), 'look')],
  agents: [1, down('finished', 'agents')], github: [1, down('failing', 'github')],
  rick: [1.05, down(across('ball', 'hearing'), across(down('thinking', 'done', 'here'), 'asking'))],
  'rick-settings': [0.565, across('start', 'minds', 'voices')]
};
const namesIn = part => typeof part === 'string' ? [part] : part.inside.flatMap(namesIn);

async function takeScene(page, name) {
  await page.js(`(async () => { demoCalm(); ${SCENES[name]}; draw() })().then(() => 0)`); await wait(SETTLES_LATER[name] ?? SETTLES_MS);
  await page.js(`document.querySelectorAll('.eq i').forEach((bar, i) => { bar.style.transform = \`scaleY(\${[0.5, 1, 0.7, 0.35][i % 4]})\` }); 0`); await wait(150);
  // The ball of Rick is beside the island while it is closed.
  const area = JSON.parse(await page.js(`(() => {
    const island = isl.getBoundingClientRect(), ball = document.querySelector('#seat')?.getBoundingClientRect(), hasBall = cfg.rick.on && !S.exp && !S.note && ball?.width > 0, x = hasBall ? Math.min(ball.x, island.x) : island.x;
    return JSON.stringify({ x, y: island.y, width: island.right - x, height: island.height });
  })()`));
  return { ...area, image: await page.picture(area) };
}
async function compose(page, file, [size, part], taken) {
  const shown = part => typeof part === 'string' ? `<img src="data:image/png;base64,${taken[part].image}" style="width:${taken[part].width * size}px">` : `<div style="flex-direction:${part.way}">${part.inside.map(shown).join('')}</div>`;
  const html = `<style>body{margin:0}section{box-sizing:border-box;min-height:100vh;width:${WIDTH}px;padding:52px 30px;display:flex;justify-content:center;background:linear-gradient(135deg,#c8d6e6,#d9d8db 38%,#e9dacf 68%,#e6bfb0)}div{display:flex;align-items:center;justify-content:center;gap:26px}img{display:block;flex:none;filter:drop-shadow(0 14px 22px #0000004d)}</style><section>${shown(part)}</section>`;
  await page.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 100, deviceScaleFactor: SHARPNESS, mobile: false });
  await page.js(`document.open(); document.write(${JSON.stringify(html)}); document.close(); Promise.all([...document.images].map(image => image.decode())).then(() => 0)`);
  const height = 2 * Math.ceil(await page.js(`document.querySelector('section').offsetHeight`) / 2);
  await page.js(`document.querySelector('section').style.height = '${height}px'; 0`);
  writeFileSync(join(IMAGES, file + '.png'), Buffer.from(await page.picture({ x: 0, y: 0, width: WIDTH, height }), 'base64'));
  console.log(file, WIDTH * SHARPNESS, height * SHARPNESS);
}

async function takePictures(files) {
  const page = await openPage(ISLAND), taken = {}, failed = [];
  try {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await page.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: ISLAND_SHARPNESS, mobile: false });
    await page.js(PREPARED);
    for (const name of new Set(files.flatMap(file => namesIn(PICTURES[file][1])))) {
      try { taken[name] = await takeScene(page, name) } catch (reason) { failed.push(`${name}: ${reason.stack}`) }
    }
    if (failed.length) throw new Error(failed.join('\n'));
    for (const file of files) await compose(page, file, PICTURES[file], taken);
    if (page.errors.length) console.log('errors in the page:', page.errors);
  } finally { page.close(); setTimeout(() => process.exit(), 300) }
}
const asked = process.argv.slice(2), unknown = asked.filter(name => !PICTURES[name]);
if (unknown.length) { console.error('There is no picture called', unknown.join(', ')); process.exitCode = 1 } else takePictures(asked.length ? asked : Object.keys(PICTURES));
