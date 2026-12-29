/* The sounds Rick makes when he is called by the shortcut, chosen in the page of his voice. They live in Rust (voice/cue.rs). */

const CUE_SETS = ['alive', 'drop', 'wood', 'glass', 'silk', 'star'], NO_CUES = 'none', CUE_MAKER = 'cues';
const CUE_MOMENTS = ['on', 'done', 'ask', 'unclear', 'off'], NEXT_CUE_MS = 1300;
const playCue = (what, set = cfg.rick.sounds) => { if (set !== NO_CUES) return invoke('rick_cue', { set, what }) };

/* one after the other, until another sample is asked for or this one is stopped */
async function playCueSet(set) {
  const mine = sampleHeard;
  for (const what of CUE_MOMENTS) {
    if (sampleHeard !== mine) return;
    playCue(what, set);
    await new Promise(done => setTimeout(done, NEXT_CUE_MS));
  }
}

const cueHint = set => set === NO_CUES ? '' : `<small>${tr(`cue.${set}_hint`)}</small>`;
const hearCues = set => set === NO_CUES ? '' : bt('cuehear:' + set, isSampleHeard(CUE_MAKER, set) ? 'pause' : 'play', tr('cue.hear', { name: tr('cue.' + set) }), 'sm');
const cueOption = set => `<div class="voice-option">${hearCues(set)}<button class="g" data-do="cueuse:${set}" aria-pressed="${cfg.rick.sounds === set}"><b>${tr('cue.' + set)}</b>${cueHint(set)}${cfg.rick.sounds === set ? I('ok') : ''}</button></div>`;
const cuesCard = () => `<div class="group-name">${tr('cue.title')}</div><div class="hint">${tr('cue.hint')}</div><div class="card cues"><div class="voice-options">${[...CUE_SETS, NO_CUES].map(cueOption).join('')}</div></div>`;

const { draw: drawSpeaking } = RICK_PARTS.rickspeak;
RICK_PARTS.rickspeak.draw = () => drawSpeaking() + cuesCard();
Object.assign(A, {
  cuehear(set) { return hearSample(CUE_MAKER, set, '', () => playCueSet(set)) },
  cueuse(set) { if ([...CUE_SETS, NO_CUES].includes(set)) saveRick({ sounds: set }) }
});
