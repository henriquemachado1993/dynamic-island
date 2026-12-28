const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ language = 'pt', works = true, speaks = true, ears = null } = {}) {
  let typed, n = 0, time = 0;
  const heard = [], known = {
    A: {}, RICK_PARTS: { rickspeak: { draw: () => 'voices ', opens() { known.wasOpened = true } } }, cfg: { rick: { voice: { speaks } } }, speeches: [], rickEars: ears, tr: String, esc: text => String(text).replace(/</g, '&lt;'), I: String, bt: act => `[${act}]`, inCard: String, undoRow: () => '',
    localeOf: code => ({ pt: 'pt-BR', en: 'en-US' })[code], languageInUse: () => language, offerUndo: (tab, text, restore) => { known.restore = restore }, draw() {}, typeIn: name => { known.typing = name }, stopSample() {}, closeEars: () => heard.push('closed'),
    speechInUse: () => ({ id: 'supertonic' }), voiceInUse: () => ({ id: 'M1' }), tryVoice: async (...given) => { heard.push(given); return works }, document: { addEventListener: (event, act) => { typed = act } }, V: { x: () => 'drawn' }, key: () => 'x', html: '', Date: { now: () => ++time },
    collection() { const kept = new Map(); return { all: () => [...kept.values()], find: id => kept.get(id), put(record) { kept.delete(record.id); kept.set(record.id, record); return record }, add(record) { return this.put({ id: 'n' + ++n, ...record }) }, remove: id => kept.delete(id) } }
  };
  const loaded = loadScripts(['said-names.js'], known, ['namesToSay', 'saidNames']);
  const type = (id, part, value) => typed({ target: { dataset: { text: 'saidname', id, part }, value } });
  return { ...known, ...loaded, known, heard, type, told: locale => JSON.parse(JSON.stringify(loaded.namesToSay(locale))), page: () => known.RICK_PARTS.rickspeak.draw(), teach(name, sound) { known.A.saidadd(); const { id } = loaded.saidNames.all().at(-1); type(id, 'name', name); type(id, 'sound', sound); return id } };
}

test('a name goes with what he says only when it is whole, and only in its language', () => {
  const { teach, told } = load();
  teach('Kubernetes', 'Cubernétis'); teach('Half', ' ');
  assert.deepEqual(told('pt-BR'), [{ name: 'Kubernetes', sound: 'Cubernétis' }]);
  assert.deepEqual(told('en-US'), []);
});

test('the newest is the first field, also after an older one is changed, and is typed into at once', () => {
  const { teach, type, page, known } = load();
  const old = teach('<Old>', 'x'); teach('New', 'y'); type(old, 'sound', 'z');
  assert.match(page(), /^voices .*New.*&lt;Old>/);
  assert.equal(known.typing, 'saidname');
});

test('an empty one is not kept, and a deleted one comes back with undo', () => {
  const { A, teach, saidNames, known } = load();
  A.saidadd(); A.saidadd();
  assert.equal(saidNames.all().length, 1);
  known.RICK_PARTS.rickspeak.opens();
  assert.ok(known.wasOpened && !saidNames.all().length);
  A.saiddrop(teach('Ana', 'Âna'));
  assert.equal(saidNames.all().length, 0);
  known.restore();
  assert.equal(saidNames.all()[0].name, 'Ana');
});

test('it is heard in the voice in use, or in the one of Windows, and never by the microphone', async () => {
  const { A, teach, heard } = load({ works: false, ears: {} });
  await A.saidhear(teach('Ana', 'Âna'));
  assert.equal(JSON.stringify(heard), JSON.stringify(['closed', ['supertonic', 'M1', 'pt', 'Ana'], ['windows', '', 'pt', 'Ana']]));
});

test('with Rick silent there is nothing to teach', () => assert.equal(load({ speaks: false }).page(), 'voices '));
