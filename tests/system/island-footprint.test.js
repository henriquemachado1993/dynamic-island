const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const MB = 1048576, GB = 1024 * MB;
const part = (role, memory, cpu = 0, name = '') => ({ role, name, memory: memory * MB, cpu });
function load({ rickOn = true, frees = true } = {}) {
  const heard = {}, asked = [], flashed = [];
  const known = {
    A: {}, cfg: { rick: { on: rickOn } }, GIGABYTE: GB, sizeText: bytes => (bytes / GB).toFixed(1) + ' GB', oneDecimal: number => number.toFixed(1),
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text).replace(/</g, '&lt;'), I: String,
    HUNCH_NAMES: { gemma: 'EmbeddingGemma' }, mindName: id => ({ claude: 'Claude Code', antigravity: 'Antigravity' })[id] ?? id, draw() {}, flash: (kind, _, about) => flashed.push([kind, about.text]),
    listen: (event, hear) => { heard[event] = hear },
    invoke: async (command, given) => { asked.push([command, given?.wanted]); return command === 'footprint_disk' ? 1100 * MB : frees }
  };
  const scripts = loadScripts(['island-footprint.js'], known, ['askFootprint', 'footprintCard']);
  const read = (parts, more = {}) => heard.footprint({ total: 32 * GB, used: 14 * GB, parts, card_memory: 0, ...more });
  return { ...known, ...scripts, asked, flashed, read };
}
const idle = [part('island', 9), part('screen', 98, 0.1)];

test('it says it is measuring, and forgets the numbers of the last visit', async () => {
  const { askFootprint, footprintCard, read, asked } = load();
  await askFootprint(true);
  assert.match(footprintCard(), /foot\.measuring/);
  read(idle);
  assert.match(footprintCard(), /107 MB.*foot\.of_memory 32 GB/);
  assert.match(footprintCard(), /foot\.disk.*1\.1 GB/s);
  await askFootprint(false);
  assert.match(footprintCard(), /foot\.measuring/);
  assert.deepEqual(asked, [['footprint_watch', true], ['footprint_disk', undefined], ['footprint_watch', false]]);
});

test('Rick shows each thing he opened, and nothing when he is closed or off', () => {
  const { footprintCard, read } = load();
  read(idle);
  assert.match(footprintCard(), /foot\.nothing/);
  read([...idle, part('connection', 40, 0, '<bank>'), part('mind', 310, 1.6, 'claude'), part('mind', 5, 0, 'agy'), part('voice', 290, 2), part('hearing', 570, 1)]);
  const card = footprintCard();
  assert.ok(card.indexOf('foot.hearing') < card.indexOf('foot.voice') && card.indexOf('foot.voice') < card.indexOf('Claude Code'));
  assert.match(card, /Antigravity.*foot\.connection &lt;bank>/s);
  assert.match(card, /4\.6%/);
  const off = load({ rickOn: false });
  off.read(idle);
  assert.doesNotMatch(off.footprintCard(), /Rick/);
});

test('the processor is not made up before the second reading', () => {
  const { footprintCard, read } = load();
  read([part('island', 9, null), part('screen', 98, null)]);
  assert.match(footprintCard(), /…/);
  assert.doesNotMatch(footprintCard(), /0%/);
});

test('the rows open and close', () => {
  const { footprintCard, read, A } = load();
  read(idle);
  assert.doesNotMatch(footprintCard(), /foot\.screen/);
  A.footfold('island');
  assert.match(footprintCard(), /foot\.screen.*foot\.program/s);
});

test('the model of this computer can leave the memory, and a failure is told', async () => {
  const model = [...idle, part('model', 640, 3, 'qwen3:8b')];
  const { footprintCard, read, A, asked } = load();
  read(model, { card_memory: 6 * GB });
  assert.match(footprintCard(), /qwen3:8b.*foot\.on_card 6\.0 GB/s);
  A.freemodel();
  await null;
  assert.match(footprintCard(), /data-do="freemodel" disabled/);
  assert.equal(asked.at(-1)[0], 'footprint_free_model');
  read(idle);
  assert.doesNotMatch(footprintCard(), /freemodel/);

  const stuck = load({ frees: false });
  stuck.read(model);
  stuck.A.freemodel();
  await new Promise(setImmediate);
  assert.deepEqual(stuck.flashed, [['failed', 'foot.free_failed']]);
  assert.doesNotMatch(stuck.footprintCard(), /disabled/);
});
