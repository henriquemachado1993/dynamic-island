const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const GB = 1073741824;
const disk = (letter, free) => ({ letter, name: '<disk>', place: 'internal', free: free * GB, total: 100 * GB });
function load({ coder = true, drives = [], pads = [], bluetooth = [] } = {}) {
  const read = [];
  const known = {
    H: {}, A: {}, TAB_SHOWN: {}, PAGE_INSIDE: {}, LEAVE_PAGE: {}, KIND_SYMBOLS: {}, DRIVE_NAMES: {}, ALMOST_FULL: 0.9,
    hardware: { drives }, sys: { bluetooth }, codes: () => coder, tr: (key, blanks) => key + (blanks?.name ? ' ' + blanks.name : ''),
    esc: text => String(text).replace(/</g, '&lt;'), I: String, T: String, bt: () => '', rng: () => '', sizeText: String,
    controllersWithCharge: () => pads, isLow: ({ battery }) => battery <= 20,
    graphicsRows: () => '', networkCard: () => '[net]', outputRows: () => '[outputs]', drivesCard: () => '', devicesCard: () => '', portsCard: () => '[ports]',
    askPing: shown => read.push(['ping', shown]), askPorts: shown => read.push(['ports', shown]), footprintCard: () => '[footprint]', askFootprint: shown => read.push(['footprint', shown])
  };
  loadScripts(['system-pages.js'], known, []);
  return { ...known, read };
}

test('each reading happens only while its page is on screen', () => {
  const { A, TAB_SHOWN, read, H } = load();
  TAB_SHOWN.sys(true);
  assert.deepEqual(read, []);
  A.syspage('net'); A.syspage('ports'); A.syspage('island'); TAB_SHOWN.sys(false);
  assert.deepEqual(read, [['ping', true], ['ping', false], ['ports', true], ['ports', false], ['footprint', true], ['footprint', false]]);
  TAB_SHOWN.sys(true);
  assert.match(H.sys(), /data-do="syspage:summary" aria-pressed="true"/);
});

test('the ports page is only for who writes code', () => {
  assert.match(load().H.sys(), /syspage:ports/);
  assert.doesNotMatch(load({ coder: false }).H.sys(), /syspage:ports/);
  assert.match(load({ coder: false }).H.sys(), /syspage:island/);
});

test('the summary shows first what needs attention, and nothing when all is well', () => {
  assert.doesNotMatch(load({ drives: [disk('C:', 50)] }).H.sys(), /row alert/);
  const page = load({ drives: [disk('C:', 50), disk('D:', 5)], pads: [{ name: 'pad', battery: 15 }], bluetooth: [{ name: 'mouse', kind: 'input', battery: 10 }, { name: 'phones', kind: 'headset', battery: 80 }] }).H.sys();
  assert.equal(page.match(/row alert/g).length, 3);
  assert.match(page, /&lt;disk> D:(?!:)/);
  assert.ok(page.indexOf('row alert') < page.indexOf('data-w="cpu"'));
});

test('Backspace leaves a page for the summary, and an empty page says so', () => {
  const { A, H, LEAVE_PAGE } = load();
  assert.equal(LEAVE_PAGE.sys(), false);
  A.syspage('devices');
  assert.match(H.sys(), /sys\.no_devices/);
  assert.equal(LEAVE_PAGE.sys(), true);
  assert.match(H.sys(), /data-w="cpu"/);
});
