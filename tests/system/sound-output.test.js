const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const device = (id, current = false) => ({ id, name: `<${id}>`, kind: 'speakers', current });
function setUp(devices, { refuses = false } = {}) {
  const asked = [], heard = {}, later = [];
  const invoke = async (command, given) => {
    if (command === 'sound_outputs') return devices.map(output => ({ ...output }));
    asked.push(given.id);
    if (!refuses) devices.forEach(output => { output.current = output.id === given.id });
    return !refuses;
  };
  const known = { A: {}, S: {}, sys: { output: 'Speakers' }, invoke, draw() {}, listen: (event, hear) => { heard[event] = hear }, setTimeout: run => later.push(run), clearTimeout() {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join() : ''), I: name => `(${name})`, esc: text => String(text).replace(/</g, '&lt;') };
  return { ...known, asked, heard, later, ...loadScripts(['sound-output.js'], known, ['readOutputs', 'outputRows', 'outputTitle', 'outputJustChosen']) };
}

test('with one device there is nothing to choose', async () => {
  const { readOutputs, outputRows } = setUp([device('speakers', true)]);
  await readOutputs();
  assert.match(outputRows(), /&lt;speakers>/);
  assert.doesNotMatch(outputRows(), /data-do/);
});

test('the list opens, marks the one in use and closes once another is chosen', async () => {
  const { A, readOutputs, outputRows, asked, outputJustChosen } = setUp([device('speakers', true), device('headset')]);
  await readOutputs();
  assert.doesNotMatch(outputRows(), /useoutput/);
  A.pickoutput();
  assert.match(outputRows(), /useoutput:speakers" aria-pressed="true"[\s\S]*useoutput:headset" aria-pressed="false"[\s\S]*&lt;headset>/);
  await A.useoutput('headset');
  assert.deepEqual(asked, ['headset']);
  assert.ok(outputJustChosen());
  assert.match(outputRows(), /sound\.output<small>&lt;headset>/);
  assert.doesNotMatch(outputRows(), /useoutput/);
});

test('refused by Windows, the list stays open and says so', async () => {
  const { A, readOutputs, outputRows } = setUp([device('speakers', true), device('headset')], { refuses: true });
  await readOutputs(); A.pickoutput();
  await A.useoutput('headset');
  assert.match(outputRows(), /useoutput:headset[\s\S]*sound\.not_changed/);
});

for (const [front, said] of [['FxSound', /sound\.through &lt;headset>,&lt;FxSound>/], ['other', /&lt;other>[\s\S]*sound\.taken_back &lt;other>/]]) test(`${front} going back to the front is told as what it is`, async () => {
  const devices = [device(front, true), device('headset')], { A, outputRows, readOutputs, later } = setUp(devices);
  await readOutputs(); await A.useoutput('headset');
  devices.forEach(output => { output.current = output.id === front });
  await later.pop()();
  assert.match(outputRows(), said);
});

test('the part of the name that tells the devices apart comes first', () => {
  const { outputTitle } = setUp([]), name = text => Object.values(outputTitle(text));
  assert.deepEqual(name('Speakers (Realtek(R) Audio)'), ['Realtek Audio', 'Speakers']);
  assert.deepEqual(name('Alto-falantes (2- USB Audio)'), ['USB Audio', 'Alto-falantes']);
  assert.deepEqual(name('MSI G271 (NVIDIA High Definition Audio)'), ['MSI G271', 'NVIDIA High Definition Audio']);
  assert.deepEqual(name('Headset'), ['Headset', '']);
});

test('a program that calls itself a screen is shown as speakers', async () => {
  const { A, readOutputs, outputRows } = setUp([{ id: 'nv', name: 'Speakers (NVIDIA Broadcast)', kind: 'screen', current: true }, { id: 'tv', name: 'LG TV (HDMI)', kind: 'screen', current: false }]);
  await readOutputs(); A.pickoutput();
  assert.match(outputRows(), /useoutput:nv"[^>]*>\(speaker\)<span class="g">NVIDIA Broadcast<\/span>[\s\S]*useoutput:tv"[^>]*>\(screen\)/);
});
