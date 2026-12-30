/* How Rick looks: the form of his ball, each one shown moving, how finely
   it is drawn (orb-detail.js), what it does at rest
   (orb-rest.js), and whether it has eyes. In the first part of his page. */

const lookTile = look => `<button class="look" role="radio" aria-checked="${lookInUse() === look}" data-do="ricklook:${look}">${orb('', look)}<span>${tr('look.' + look)}<small>${look === 'lights' ? tr('look.lights_hint') : ''}</small></span></button>`;
/* without a graphics card only the lights can be drawn */
const looksOffered = () => Object.keys(ORB_LOOKS).filter(canDraw);
const restTile = move => `<button class="look" role="radio" aria-checked="${restInUse() === move}" data-do="rickrests:${move}">${orb('', '', move)}<span>${tr('rest.' + move)}<small>${tr(`rest.${move}_hint`)}</small></span></button>`;
/* for who asked Windows for less motion he stays still, whatever is chosen */
const restCard = () => `<div class="group-name">${tr('rest.title')}</div>${lessMotion.matches ? `<div class="hint">${tr('rest.less_motion')}</div>` : ''}<div class="looks rests" role="radiogroup" aria-label="${tr('rest.title')}">${Object.keys(REST_MOVES).map(restTile).join('')}</div>${inCard(rowSaying(tr('rest.gestures'), tr('rest.gestures_hint'), switchFor('rickgestures', cfg.rick.gestures !== false, tr('rest.gestures')), orb('', '', 'gestures')))}`;
const detailChoice = () => `<div class="seg" role="radiogroup" aria-label="${tr('detail.title')}">${Object.keys(ORB_DETAILS).map(detail => `<button role="radio" aria-checked="${detailInUse() === detail}" aria-pressed="${detailInUse() === detail}" data-do="rickdetail:${detail}">${tr('detail.' + detail)}</button>`).join('')}</div>`;
const detailCard = () => inCard(rowSaying(tr('detail.title'), tr(`detail.${detailInUse()}_hint`), detailChoice()));
const lookCard = () => `<div class="group-name">${tr('look.title')}</div>${looksOffered().length > 1 ? `<div class="looks" role="radiogroup" aria-label="${tr('look.title')}">${looksOffered().map(lookTile).join('')}</div>` : `<div class="hint">${tr('look.no_card')}</div>`}${detailCard()}${restCard()}${inCard(rowSaying(tr('look.eyes'), tr('look.eyes_hint'), switchFor('rickeyes', cfg.rick.eyes, tr('look.eyes'))))}${looksOffered().includes('bubbles') ? `<div class="hint">${tr('look.credit')}</div>` : ''}`;
const { draw: drawStart } = RICK_PARTS.rick;
RICK_PARTS.rick.draw = () => drawStart() + lookCard();
Object.assign(A, {
  ricklook(look) { if (Object.hasOwn(ORB_LOOKS, look)) saveRick({ look }); wakeOrb() },
  rickdetail(detail) { if (Object.hasOwn(ORB_DETAILS, detail)) saveRick({ detail }); wakeOrb() },
  rickrests(move) { if (Object.hasOwn(REST_MOVES, move)) saveRick({ rests: move }); wakeOrb() },
  rickgestures() { saveRick({ gestures: cfg.rick.gestures === false }); wakeOrb() },
  rickeyes() { saveRick({ eyes: !cfg.rick.eyes }); tellGaze(); wakeOrb() }
});
tellGaze();
