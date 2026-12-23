const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load-scripts.js');

const device = (id, current = false) => ({ id, name: `<${id}>`, current });
function setUp(devices, { refuses = false } = {}) {
  const asked = [], heard = {}, later = [];
  const invoke = async (command, given) => {
    if (command === 'sound_outputs') return devices.map(output => ({ ...output }));
    asked.push(given.id);
    if (!refuses) devices.forEach(output => { output.current = output.id === given.id });
    return !refuses;
  };
  const known = { A: {}, S: {}, sys: { output: 'Speakers' }, invoke, draw() {}, listen: (event, hear) => { heard[event] = hear }, setTimeout: run => later.push(run), clearTimeout() {}, tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join() : ''), I: name => `(${name})`, esc: text => String(text).replace(/</g, '&lt;') };
  return { ...known, asked, heard, later, ...loadScripts(['sound-output.js'], known, ['readOutputs', 'outputRows', 'outputCard', 'outputJustChosen']) };
}

test('with one device there is nothing to choose', async () => {
  const { readOutputs, outputRows, outputCard } = setUp([device('speakers', true)]);
  await readOutputs();
  assert.match(outputRows(), /Speakers/);
  assert.doesNotMatch(outputRows(), /data-do/);
  assert.equal(outputCard(), '');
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
  assert.doesNotMatch(outputRows(), /useoutput/);
});

test('refused by Windows, the list stays open and says so', async () => {
  const { A, readOutputs, outputRows } = setUp([device('speakers', true), device('headset')], { refuses: true });
  await readOutputs(); A.pickoutput();
  await A.useoutput('headset');
  assert.match(outputRows(), /useoutput:headset[\s\S]*sound\.not_changed/);
});

test('a program that takes the sound back is explained', async () => {
  const devices = [device('enhancer', true), device('headset')], { A, outputRows, readOutputs, later } = setUp(devices);
  await readOutputs(); await A.useoutput('headset');
  devices.forEach(output => { output.current = output.id === 'enhancer' });
  await later.pop()();
  assert.match(outputRows(), /sound\.passes &lt;headset>,&lt;enhancer>/);
});
