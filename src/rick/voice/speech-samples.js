/* A few words of each voice, recorded and kept in the island, so it is heard before anything is downloaded. */

const SAMPLE_FOLDER = 'voices/';
/* { key, stop } of the one being heard */
let sampleHeard = null, sampleOutput = null;
const sampleKey = (maker, voice) => `${maker}/${voice}`;
const isSampleHeard = (maker, voice) => sampleHeard?.key === sampleKey(maker, voice);
const sampleFile = (maker, voice, language) => `${SAMPLE_FOLDER}${maker}-${voice}-${language}.webm`;

function stopSample() {
  const heard = sampleHeard;
  sampleHeard = null;
  heard?.stop();
}
/* not with a media element, which Windows would show as a song */
async function playRecording(key, address) {
  sampleOutput ??= new AudioContext();
  const sound = await sampleOutput.decodeAudioData(await (await fetch(address)).arrayBuffer());
  // Another one was asked for meanwhile.
  if (sampleHeard?.key !== key) return;
  const source = new AudioBufferSourceNode(sampleOutput, { buffer: sound });
  source.connect(sampleOutput.destination);
  sampleHeard.stop = () => source.stop();
  source.start();
  await new Promise(done => { source.onended = done });
}
/* `speaks` does it live, for voices that have no recording because they are already here */
async function hearSample(maker, voice, language, speaks) {
  const key = sampleKey(maker, voice), wasHeard = isSampleHeard(maker, voice);
  stopSample();
  if (wasHeard) return draw();
  // The microphone would take the sample for a request.
  if (rickEars) closeEars();
  sampleHeard = { key, stop: () => invoke('rick_quiet') };
  draw();
  try { await (speaks ? speaks() : playRecording(key, sampleFile(maker, voice, language))) } catch (why) { console.error('voice sample', why) }
  if (sampleHeard?.key === key) { sampleHeard = null; draw() }
}
