const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

function load() {
  const heard = {}, known = {
    P: {}, H: {}, N: {}, A: {}, S: {}, shelf: [], load: (name, usual) => usual, store() {}, draw() {}, invoke: async () => true, flash() {},
    listen: (event, hear) => { heard[event] = hear }, document: { addEventListener() {} }, tr: (key, blanks) => key + (blanks?.width ?? ''), esc: String, I: String, bt: act => `<button data-do="${act}">`
  };
  loadScripts(['files.js'], known, []);
  return { ...known, heard };
}
const image = (img, w, kept) => ({ img, w, h: 1, thumb: '', kept });

test('an image that can no longer be copied leaves the history, and the rest stays', () => {
  const { heard, H } = load();
  heard.clip('text');
  heard.clip_image(image('a', 101, ['a'])); heard.clip_image(image('b', 102, ['b', 'a']));
  assert.match(H.clip(), /clip\.image102.*clip\.image101.*text/s);
  heard.clip_image(image('c', 103, ['c', 'b']));
  assert.match(H.clip(), /clip\.image103.*clip\.image102.*text/s);
  assert.doesNotMatch(H.clip(), /clip\.image101/);
});

test('a pinned image stays even when it is no longer among the recent ones', async () => {
  const { heard, H, A } = load();
  heard.clip_image(image('a', 101, ['a']));
  await A.pin(H.clip().match(/data-do="pin:(\d+)/)[1]);
  heard.clip_image(image('b', 102, ['b']));
  assert.match(H.clip(), /clip\.image101/);
});
