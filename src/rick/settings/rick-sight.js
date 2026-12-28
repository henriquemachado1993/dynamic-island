/* Whether Rick may see the window in front and click in it. On by default, as the user of this project chose: everything he
   sees goes to the AI in use, so what goes, and what never does, is written beside the switch. */

const sightCard = () => inCard(rowSaying(tr('sight.title'), tr('sight.hint'), switchFor('ricksees', cfg.rick.sees, tr('sight.title')))) + `<div class="hint">${tr('sight.never')}</div>`;
const { draw: drawPermissions } = RICK_PARTS.rickask;
RICK_PARTS.rickask.draw = () => drawPermissions() + sightCard();
A.ricksees = () => saveRick({ sees: !cfg.rick.sees });
