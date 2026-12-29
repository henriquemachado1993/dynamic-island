/* The bars beside what plays. Each one follows a range of the sound (src-tauri/src/audio.rs), the lowest in the middle, where
   the beat shows, and the highest at the ends. The middle rises more, so together they look like a wave. */

/* from left to right: which range the bar follows, from 0 for the lowest, and how high it may go */
const SOUND_BARS = [[3, 0.5], [1, 0.8], [0, 1], [2, 0.76], [4, 0.46]];
/* as high as it is wide: a dot */
const LOWEST_BAR = 0.19;
const barHeight = (level, most) => LOWEST_BAR + (most - LOWEST_BAR) * level / 100;
/* cut and not squeezed, so the ends stay round at any height */
const barCut = height => `inset(${((1 - height) * 50).toFixed(1)}% 0 round 2px)`;
const eq = () => `<span class="eq${sys?.media?.playing ? '' : ' off'}">${'<i></i>'.repeat(SOUND_BARS.length)}</span>`;
/* `levels`: one for each range, 0 to 100, from what is playing right now */
function moveSoundBars(levels) {
  const cuts = SOUND_BARS.map(([range, most]) => barCut(barHeight(levels[range], most)));
  document.querySelectorAll('.eq:not(.off)').forEach(bars => cuts.forEach((cut, i) => { bars.children[i].style.clipPath = cut }));
}
listen('levels', moveSoundBars);
