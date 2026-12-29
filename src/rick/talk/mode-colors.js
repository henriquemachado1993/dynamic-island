/* The colours of Rick's ball: one for each way he asks, so it is known at a glance how free he is. The usual one is his
   own face. Red belongs only to the mode that asks nothing. The name of the mode is always written too. */

/* `base` is under four lights, as vivid as they show, so the ball needs no filter over it. `tint` marks the row of the mode. */
const MODE_COLORS = {
  manual: { base: '#053d2a', lights: ['60,225,130', '180,255,140', '0,190,120', '130,255,230'], tint: '#4ade80' },
  plan: { base: '#08205f', lights: ['50,130,255', '90,220,255', '40,110,255', '175,200,255'], tint: '#5aa9ff' },
  auto: { base: '#690b3f', lights: ['255,143,85', '255,216,72', '255,85,166', '59,249,255'], tint: '#ff8a66' },
  files: { base: '#32106b', lights: ['175,105,255', '240,130,255', '135,80,255', '140,160,255'], tint: '#b58cff' },
  free: { base: '#5c0606', lights: ['255,60,45', '255,130,60', '235,20,40', '255,150,140'], tint: '#ff5a4d' }
};
/* The same for the other looks (orb-looks.js), which are drawn by the graphics card. The freer the mode, the more `energy`. */
const VIVID_MODES = {
  manual: { base: '#04251f', lights: ['#0fbf8a', '#8cf5b0', '#0a8f86', '#d8ffe9'], tint: '#35d39a', energy: 0.45 },
  plan: { base: '#07134a', lights: ['#2f6bff', '#47d3ff', '#5a43f0', '#d6ecff'], tint: '#5b9bff', energy: 0.7 },
  auto: { base: '#4a0a3c', lights: ['#ff7a45', '#ff3f8f', '#ffc247', '#6ff1ff'], tint: '#ff8a66', energy: 1 },
  files: { base: '#230a5c', lights: ['#8a4dff', '#ff5fd2', '#5a6bff', '#f0d9ff'], tint: '#b07cff', energy: 1.25 },
  free: { base: '#3d0208', lights: ['#ff1f2e', '#ff6a1a', '#c4001f', '#ffe0a8'], tint: '#ff3b3b', energy: 1.8 }
};
const modeTint = mode => (isVividLook(lookInUse()) ? VIVID_MODES : MODE_COLORS)[mode].tint;
const modeInUse = () => isFree() ? 'free' : Object.hasOwn(MODE_COLORS, cfg.rick.mode) ? cfg.rick.mode : 'auto';
