/* Whose turn it is to speak. Who goes on right after a pause completes the request that Rick is already thinking about,
   and when he takes long he says so, once. How long a pause ends a sentence is decided in Rust (voice/pace.rs). */

const VOICE_PACES = ['quick', 'normal', 'calm'];
/* later than this it is another matter, or someone else in the room */
const JOINS_WITHIN_MS = 4000, LONG_THINKING_MS = 3000;

let isJoining = false;
/* what was already done, or is being asked, cannot be changed by what comes after */
const mayJoin = () => rickBusy() && rickTalk.isSpoken && !rickTalk.ask && !rickTalk.acts.length && Date.now() - rickTalk.askedAt < JOINS_WITHIN_MS;
/* nothing is done until it is known what is being said */
function startJoining() {
  if (!mayJoin()) return;
  isJoining = true;
  invoke('rick_goes_on');
}
function dropJoining() {
  if (!isJoining) return;
  isJoining = false;
  invoke('rick_join', { words: '' });
}
async function joinRequest(words) {
  const talk = rickTalk;
  isJoining = false; talk.wasJoined = true; talk.text += ' ' + words; breakSilence(talk); draw();
  if (await invoke('rick_join', { words })) return;
  // He ended at that very moment, so it becomes the next request.
  if (rickBusy()) talk.unheard = words; else askRick(words, true);
}

/* counted from the last thing the user said */
function breakSilence(talk) {
  const wait = talk.wait = {};
  setTimeout(() => {
    if (rickTalk === talk && talk.wait === wait && talk.stage === 'thinking' && !talk.acts.length && rickEars?.stage === 'listening' && maySpeak()) sayAloud(tr('rick.voice_moment'));
  }, LONG_THINKING_MS);
}
