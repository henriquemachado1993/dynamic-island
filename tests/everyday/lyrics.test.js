const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
function load(cfg, isFilm = false) {
  const asked = [], sys = { media: { title: 'Song', artist: 'Band', app: 'Spotify.exe', duration: 60, position: 0, playing: true } };
  const known = {
    P: {}, V: {}, A: {}, N: {}, values: {}, ranges: {}, summary: {}, cfg, sys, S: { exp: 'music' }, art: null, view: null, dock: { style: { setProperty() {} } },
    listen() {}, setInterval() {}, setTimeout() {}, store() {}, draw() {}, document: { addEventListener() {} }, tr: key => key, esc: String, I: String, T: String, bt: () => '', rng: () => '', hub: () => '', eq: () => '', isVideo: () => isFilm, videoPlayer: () => '[video]', coverWithSource: () => '',
    getJson: async address => { asked.push(address); return [{ duration: 60, syncedLyrics: '[00:01.00] words' }] }
  };
  loadScripts(['music.js'], known, []);
  return { ...known, asked };
}

test('the words are asked for once, as soon as the player opens', async () => {
  const { V, asked } = load({ lyrics: true });
  assert.match(V['x-music'](), /music\.lyrics_loading/);
  await tick();
  assert.match(V['x-music'](), /class="lyrics"/);
  assert.equal(asked.length, 1);
});

test('nothing is asked until they are turned on, and then at once', () => {
  const { V, A, asked } = load({});
  V['x-music']();
  assert.equal(asked.length, 0);
  A.lyricsok(); V['x-music']();
  assert.equal(asked.length, 1);
});

test('the name of a film is never sent to look for lyrics', async () => {
  const { V, asked } = load({ lyrics: true }, true);
  assert.equal(V['x-music'](), '[video]');
  await tick();
  assert.equal(asked.length, 0);
});
