/* Out of the way: closed and pushed to the edge, the island becomes a thin line, and the rest of what is behind it,
   such as a browser's tabs, can be clicked. A click on the line brings it back, and so do the shortcut, the tray and
   opening the app again. */

const PUSHED_AT = 14, AT_THE_EDGE = 2, TUCK_TIP_MS = 7000;
/* from here up a notice is worth interrupting for, and these answer something the user asked for */
const WORTH_COMING_BACK = 2, ALWAYS_TOLD = new Set(['failed', 'micswitch']);

const waitsForAnswer = () => INSISTENT.some(kind => running()[kind]);
/* by itself, when the user asked for it and nothing is active: it comes back as soon as something starts */
const restsTucked = () => !!cfg.hide && !act().length;
const isTucked = () => (!!S.tucked || restsTucked()) && !S.drop && !S.exp && !S.note && !waitsForAnswer();
const leftOutWhileTucked = kind => !!S.tucked && !S.exp && !ALWAYS_TOLD.has(kind) && (RANK[kind] ?? 0) < WORTH_COMING_BACK;
/* close to the edge there is little room to push, so getting there is enough */
const pushedToEdge = (moved, y) => moved < -PUSHED_AT || (moved < 0 && (cfg.pos === 'bottom' ? innerHeight - y : y) <= AT_THE_EDGE);

function tuck() {
  if (waitsForAnswer() || isTucked()) return;
  // The first time it tells how to bring it back.
  if (!load('tucktold', false)) { store('tucktold', true); flash('tucktip', TUCK_TIP_MS) }
  S.tucked = true;
}
const comeBack = () => { S.tucked = false };

/* what is listening or watching still shows, as the colour of the line */
V.tucked = () => `<button class="tuck-line${sys?.cam_app ? ' cam' : sys?.mic_app ? ' mic' : ''}" data-do="untuck" aria-label="${tr('tuck.show')}"></button>`;
N.tucktip = () => [I('ok'), tr('tuck.title'), shortcutWorks('open') ? tr('tuck.back_keys', { keys: esc(cfg.keys.label) }) : tr('tuck.back_click'), '', 440];
/* with nothing active there is no closed island to come back to, so the hub opens */
A.untuck = () => { comeBack(); if (restsTucked()) A.hub() };
listen('called', () => { A.untuck(); draw() });
