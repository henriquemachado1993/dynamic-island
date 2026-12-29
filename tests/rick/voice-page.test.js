const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load({ is_here = true, broken = '', percent = null, fetching = null } = {}) {
  const sent = [], known = {
    A: { sub() {} }, P: {}, SUB: {}, S: { sub: 'rickhear', confirming: '' }, TAB_WIDTHS: {}, TAB_SHOWN: {}, HEARD_FROM_EARS: {}, WHEN_HELPED: [], cfg: { rick: { on: true, voice: { minutes: 2, pace: 'normal', interrupts: 'never', speaks: true } } },
    rickVoice: { is_here, megabytes: 434 }, voiceBroken: broken, voiceTook: 100, voiceTimes: { heard: 600, ai: 1700, voice: 100 }, downloadOrWait: button => fetching ? 'one_download' : button, helperDoing: () => '', installFailed: () => false, rickEars: null, VOICE_PACES: ['quick', 'normal', 'calm'], INTERRUPTS: ['never', 'always'],
    readRickVoice() {}, invoke: async command => { sent.push(command) }, draw() {}, I: name => `<i ${name}>`, bt: act => `<button ${act}>`, fix: (act, name) => ({ act, name }), fixButton: ({ act }) => `<button ${act}>`, asksFor: () => '', confirmsFor: () => '', helperTerms: () => ({}), oneDecimal: value => value.toFixed(1),
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : '')
  };
  const loaded = loadScripts(['rick-page.js', 'voice-page.js'], known, ['RICK_PARTS', 'hearingSummary', 'setPercent: value => { voicePercent = value }']);
  loaded.setPercent(percent);
  return { ...known, ...loaded, sent, page: () => loaded.RICK_PARTS.rickhear.draw() };
}

test('what hears is deleted only after a question', async () => {
  const { A, S, page, sent } = load();
  assert.doesNotMatch(page(), /voiceremove/);
  S.confirming = 'delete-hearing';
  assert.match(page(), /delete_ask 434[^]*<button voiceremove>/);
  await A.voiceremove();
  assert.deepEqual([S.confirming, sent.includes('rick_voice_remove')], ['', true]);
});

test('without it, only the download is offered, and one download at a time', () => {
  assert.match(load({ is_here: false }).page(), /<button voiceget>/);
  assert.doesNotMatch(load({ is_here: false }).page(), /voicepace/);
  const waits = load({ is_here: false, fetching: { id: 'pocket' } }).page();
  assert.doesNotMatch(waits, /voiceget/);
  assert.match(waits, /one_download/);
  const coming = load({ is_here: false, percent: 62 });
  assert.match(coming.page(), /voice_getting 62[^]*<button voicestop>/);
  assert.equal(coming.hearingSummary(), 'rick.voice_getting 62');
});

test('the parts of the last answer add up to the time shown', () => {
  const { A, page } = load();
  assert.match(page(), /times_all 2\.4/);
  assert.doesNotMatch(page(), /time_ai/);
  A.rickfold('times');
  assert.match(page(), /time_heard 0\.6[^]*time_ai 1\.7[^]*time_voice 0\.1/);
});

test('what does not open is marked as missing, and what was not downloaded is only offered', () => {
  const { RICK_PARTS } = load({ broken: 'no Visual C++' });
  assert.equal(RICK_PARTS.rickhear.isMissing(), true);
  assert.equal(load().RICK_PARTS.rickhear.isMissing(), false);
  const { isMissing, isOffered } = load({ is_here: false }).RICK_PARTS.rickhear;
  assert.deepEqual([isMissing(), isOffered(), RICK_PARTS.rickhear.isOffered()], [false, true, false]);
});
