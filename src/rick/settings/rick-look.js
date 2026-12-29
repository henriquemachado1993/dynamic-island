/* How Rick looks: the form of his ball, each one shown moving, and whether it has eyes. In the first part of his page. */

const lookTile = look => `<button class="look" role="radio" aria-checked="${lookInUse() === look}" data-do="ricklook:${look}">${orb('', look)}<span>${tr('look.' + look)}<small>${look === 'lights' ? tr('look.lights_hint') : ''}</small></span></button>`;
/* without a graphics card only the lights can be drawn */
const looksOffered = () => Object.keys(ORB_LOOKS).filter(canDraw);
const lookCard = () => `<div class="group-name">${tr('look.title')}</div>${looksOffered().length > 1 ? `<div class="looks" role="radiogroup" aria-label="${tr('look.title')}">${looksOffered().map(lookTile).join('')}</div>` : `<div class="hint">${tr('look.no_card')}</div>`}${inCard(rowSaying(tr('look.eyes'), tr('look.eyes_hint'), switchFor('rickeyes', cfg.rick.eyes, tr('look.eyes'))))}${looksOffered().includes('bubbles') ? `<div class="hint">${tr('look.credit')}</div>` : ''}`;
const { draw: drawStart } = RICK_PARTS.rick;
RICK_PARTS.rick.draw = () => drawStart() + lookCard();
Object.assign(A, {
  ricklook(look) { if (Object.hasOwn(ORB_LOOKS, look)) saveRick({ look }); wakeOrb() },
  rickeyes() { saveRick({ eyes: !cfg.rick.eyes }); tellGaze(); wakeOrb() }
});
tellGaze();
