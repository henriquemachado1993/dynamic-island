const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const NOON = +new Date(2026, 11, 29, 12), AT = 600;
/* as Chrome told them to Windows on 2026-12-29 */
const HBO = { source: 'hbomax', title: 'The Mentalist', artist: '', episode: 'Red Tide', playing: true, duration: 2636, can_seek: true, can_next: true, can_previous: true };
const PRIME = { source: 'primevideo', title: 'Prime Video: The X-Files - Season 1', artist: '', playing: true, duration: 2736, can_seek: true, can_next: false, can_previous: false };
const TWITCH = { source: 'twitch', title: 'Bug Smashing!', artist: 'caspervandien', playing: true, duration: 0, can_seek: false, can_next: false, can_previous: false };
const SONG = { source: 'youtube', title: 'Rain', artist: 'Haru', playing: true, duration: 200, can_seek: true, can_next: true };
function load(media) {
  const clock = { now: NOON }, moved = [], known = {
    P: {}, A: {}, values: {}, sys: { media }, BRAND_NAMES: { hbomax: 'HBO Max', primevideo: 'Prime Video', twitch: 'Twitch' }, Date: class extends Date { static now() { return clock.now } }, songTime: () => AT, control: (what, seconds) => moved.push([what, seconds]),
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks) : ''), dateText: date => `${date.getHours()}:${date.getMinutes()}`, esc: text => String(text).replace(/</g, '&lt;'), T: String, I: String, bt: act => `[${act}]`, hub: () => '', eq: () => '', coverWithSource: () => '', playersChoice: () => '', playedBar: () => ''
  };
  return { ...known, clock, moved, ...loadScripts(['video.js'], known, ['mediaNames', 'isVideo', 'isWatching', 'videoPlayer']) };
}
const namesOf = media => { const { title, by } = load(media).mediaNames(media); return [title, by] };

test('each service is told in its own way', () => {
  assert.deepEqual(namesOf(HBO), ['The Mentalist', 'Red Tide · HBO Max']);
  assert.deepEqual(namesOf(PRIME), ['The X-Files', 'Season 1 · Prime Video']);
  assert.deepEqual(namesOf({ ...PRIME, title: 'Prime Video: Duna - Parte 2' }), ['Duna - Parte 2', 'Prime Video']);
  assert.deepEqual(namesOf(TWITCH), ['Bug Smashing!', 'caspervandien · Twitch']);
  assert.deepEqual(namesOf({ ...HBO, source: 'disneyplus', episode: null }), ['The Mentalist', 'Disney+'], 'by its name, without a logo');
  assert.deepEqual(namesOf(SONG), ['Rain', 'Haru']);
});

test('the player offers only what the service allows', () => {
  const player = media => load(media).videoPlayer(media);
  assert.match(player(HBO), /\[cmd:prev\]\[skip:-10\]\[cmd:toggle\]\[skip:10\]\[cmd:next\]/);
  assert.match(player(HBO), /video\.ends_at/);
  assert.doesNotMatch(player(PRIME), /cmd:next|cmd:prev/);
  assert.match(player(TWITCH), /video\.live/);
  assert.doesNotMatch(player(TWITCH), /skip:|ends_at/);
  assert.match(player({ ...TWITCH, title: '<b>' }), /&lt;b>/);
});

test('it ends when what is left has passed', () => assert.equal(load({ ...HBO, duration: AT + 45 * 60 }).values.endsat(), '12:45'));

test('clicks in a row add up, and it never leaves the video', () => {
  const { A, moved, clock } = load(HBO);
  A.skip('10'); A.skip('10'); A.skip('-10');
  clock.now += 60000; A.skip('10');
  assert.deepEqual(moved.map(([, seconds]) => seconds), [610, 620, 610, 610], 'later on, from where it is');
  const near = load({ ...HBO, duration: AT + 4 });
  near.A.skip('10');
  assert.equal(near.moved[0][1], AT + 4);
});

test('YouTube is still music, and a paused video is not being watched', () => {
  assert.equal(load(SONG).isVideo(SONG), false);
  assert.deepEqual([load(HBO).isWatching(), load({ ...HBO, playing: false }).isWatching(), load(null).isWatching()], [true, false, false]);
});
