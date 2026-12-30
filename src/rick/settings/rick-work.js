/* What Rick does while an agent works, each scene shown moving, whether he reacts to it, and his headphones
   (src/rick/work/). In the first part of his page, after how he looks. */

const workTile = name => `<button class="look" role="radio" aria-checked="${workInUse() === name}" data-do="rickworks:${name}"><span class="work-stage">${WORK_SCENES[name] ? '<i></i>' : ''}${dressable(orb('', '', '', name))}</span><span>${tr('work.' + name)}<small>${tr(`work.${name}_hint`)}</small></span></button>`;
const workSwitch = (name, is) => rowSaying(tr('work.' + name), tr(`work.${name}_hint`), switchFor('rick' + name, is, tr('work.' + name)));
const workCard = () => `<div class="group-name">${tr('work.title')}</div><div class="looks works" role="radiogroup" aria-label="${tr('work.title')}">${Object.keys(WORK_SCENES).map(workTile).join('')}</div>${inCard(workSwitch('reacts', reactsToAgents()) + workSwitch('phones', cfg.rick.phones !== false))}`;
const { draw: drawWithLook } = RICK_PARTS.rick;
RICK_PARTS.rick.draw = () => drawWithLook() + workCard();
Object.assign(A, {
  rickworks(name) { if (Object.hasOwn(WORK_SCENES, name)) saveRick({ works: name }); wakeOrb() },
  rickreacts() { saveRick({ reacts: !reactsToAgents() }); wakeOrb() },
  rickphones() { saveRick({ phones: cfg.rick.phones === false }); wakeOrb() }
});
