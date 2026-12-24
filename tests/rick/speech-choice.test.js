const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load({ here = ['windows'], works = true, why = null, ears = null, language = 'pt' } = {}) {
  const sent = [], closed = [];
  const known = {
    P: {}, SUB: {}, TAB_WIDTHS: {}, voiceTook: null, voiceBroken: '', rickVoice: { can_speak: true }, WHEN_HELPED: [], A: { sub() {} }, S: { confirming: '' }, HEARD_FROM_EARS: { fetching: told => sent.push(['hearing', told.percent]) }, cfg: { rick: { on: true, voice: { speaks: true } } }, rickEars: ears, voicePercent: null,
    saveRickVoice: change => Object.assign(known.cfg.rick.voice, change), closeEars: () => { closed.push(1); known.S.ears = null }, readRickVoice() {}, draw() {}, locale: () => 'pt-BR', languageInUse: () => language, console: { error() {} },
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: String, back: String, line: (name, control) => name + control, I: name => `<i ${name}>`, bt: (act, icon) => `<button ${act} ${icon}>`, fix: (act, name) => ({ act, name }), fixButton: ({ act }) => `<button ${act}>`,
    asksFor: helper => `<ask ${helper}>`, confirmsFor: ({ helper, act }) => known.S.confirming === 'install-' + helper ? `<confirm ${act}>` : '',
    fetch: async address => { sent.push(['fetch', address]); throw Error('silent') }, AudioContext: class {},
    invoke: async (command, given) => {
      sent.push([command, given]);
      const voice = id => ({ id, name: id, kind: 'f' });
      if (command === 'rick_speech') return [{ id: 'pocket', megabytes: 252, voices: language === 'pt' ? [voice('alba'), voice('vera')] : [] }, { id: 'supertonic', megabytes: 145, voices: [voice('F1')] }, { id: 'windows', megabytes: 0, voices: [voice('Microsoft Maria')] }].map(speech => ({ ...speech, is_here: here.includes(speech.id) }));
      if (command === 'rick_speech_get') { if (!why) here.push(given.id); return why }
      if (command === 'rick_speech_try') return works;
    }
  };
  const loaded = loadScripts(['rick-page.js', 'speech-samples.js', 'speech-choice.js'], known, ['readSpeeches', 'speechSummary', 'speechChosen', 'speechSpeed', 'speakingSummary', 'RICK_PARTS']);
  return { ...known, ...loaded, known, sent, closed, chosen: () => ({ maker: known.cfg.rick.voice.maker, voice: known.cfg.rick.voice.voice }), page: () => loaded.RICK_PARTS.rickspeak.draw(), names: () => sent.map(([name]) => name) };
}

test('until another is chosen he speaks with Windows, and only voices of the language are offered', async () => {
  const pt = load(); await pt.readSpeeches();
  assert.equal(pt.speechSummary(), 'speech.windows_name, Microsoft Maria');
  assert.match(pt.page(), /pocket_name[^]*supertonic_name[^]*windows_name/);
  const en = load({ language: 'en' }); await en.readSpeeches();
  assert.doesNotMatch(en.page(), /pocket_name/);
});

test('picking a voice that is not here asks before downloading, and then uses that one', async () => {
  const page = load(); await page.readSpeeches();
  page.A.speechuse('pocket,vera');
  assert.ok(!page.names().includes('rick_speech_get'));
  assert.match(page.page(), /<confirm speechget:pocket>/);
  await page.A.speechget('pocket');
  assert.deepEqual(page.chosen(), { maker: 'pocket', voice: 'vera' });
  assert.equal(page.speechSummary(), 'speech.pocket_name, vera');
});

test('a voice that does not work here, or did not come, leaves the one from before', async () => {
  for (const broken of [{ works: false }, { why: 'offline' }]) {
    const page = load(broken); await page.readSpeeches();
    await page.A.speechget('supertonic');
    assert.equal(page.chosen().maker, 'windows');
    assert.match(page.page(), broken.why ? /rick\.voice_get_failed/ : /speech\.broken/);
  }
  const stopped = load({ why: 'stopped' }); await stopped.readSpeeches(); await stopped.A.speechget('supertonic');
  assert.doesNotMatch(stopped.page(), /failed|broken/);
});

test('taking away the voice in use goes back to Windows, and another one changes nothing', async () => {
  const page = load({ here: ['windows', 'pocket', 'supertonic'] }); await page.readSpeeches();
  page.A.speechuse('pocket,alba');
  await page.A.speechremove('supertonic');
  assert.equal(page.chosen().maker, 'pocket');
  await page.A.speechremove('pocket');
  assert.equal(page.chosen().maker, 'windows');
});

test('a sample is heard without downloading, in the language of the island, and never by the microphone', async () => {
  const page = load({ ears: {} }); await page.readSpeeches();
  await page.A.speechhear('pocket,alba'); await tick();
  assert.equal(page.closed.length, 1);
  assert.deepEqual(page.sent.filter(([name]) => name === 'fetch' || name === 'rick_speech_get'), [['fetch', 'voices/pocket-alba-pt.webm']]);
  const windows = load(); await windows.readSpeeches();
  await windows.A.speechhear('windows,Microsoft Maria');
  assert.equal(windows.sent.at(-1)[1].chosen.voice, 'Microsoft Maria');
});

test('each download moves its own bar', async () => {
  const page = load(); await page.readSpeeches();
  page.HEARD_FROM_EARS.fetching({ what: 'hearing', percent: 7 });
  page.HEARD_FROM_EARS.fetching({ what: 'pocket', percent: 9 });
  assert.deepEqual(page.sent.at(-1), ['hearing', 7]);
});

test('an unknown speed is the usual one', () => {
  const page = load();
  assert.equal(page.speechSpeed(), 1);
  page.A.speechspeed('slow');
  assert.ok(page.speechSpeed() < 1);
});

test('looking at another maker changes nothing until a voice is picked', async () => {
  const page = load({ here: ['windows', 'pocket'] }); await page.readSpeeches();
  page.A.speechlook('pocket');
  assert.match(page.page(), /speechuse:pocket,alba/);
  assert.doesNotMatch(page.page(), /speechuse:windows/);
  assert.equal(page.chosen().maker, 'windows');
});

test('a voice is deleted only after a question', async () => {
  const page = load({ here: ['windows', 'pocket'] }); await page.readSpeeches();
  page.A.speechlook('pocket');
  assert.doesNotMatch(page.page(), /speechremove/);
  page.S.confirming = 'delete-speech-pocket';
  assert.match(page.page(), /speechremove:pocket/);
});

test('one download at a time, and answering in writing hides the voices', async () => {
  const page = load(); await page.readSpeeches();
  page.A.speechlook('pocket');
  assert.match(page.page(), /confirm:install-speech-pocket/);
  page.known.voicePercent = 10;
  assert.equal(page.speakingSummary(), 'speech.windows_name, Microsoft Maria');
  page.A.voicespeaks();
  assert.doesNotMatch(page.page(), /speechlook/);
  assert.equal(page.speakingSummary(), 'rick.only_written');
});
