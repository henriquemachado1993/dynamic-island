/* The page of Rick in the settings, made of his AIs, his modes and his memory. */

P.rick = '<circle cx="12" cy="12" r="7.500"/><path d="M8.500 11a4.500 4.500 0 0 1 4-3"/>';

const startsLocal = () => { const [first, ...others] = mindsInUse(); return !!foundMind(first?.id)?.is_local && others.some(({ id }) => !foundMind(id)?.is_local) };
const rickSummary = () => !cfg.rick.on ? tr('rick.off') : mindsInUse().map(({ id }) => mindName(id)).join(', ') || tr('rick.no_ai');
SUB.rick = () => back('Rick') + toggle(tr('rick.use'), cfg.rick.on, 'rickon') + `<div class="hint">${tr('rick.use_hint')}</div>` + (cfg.rick.on
  ? `<div class="group-title">${tr('rick.ais')}</div>${cfg.rick.minds.filter(({ id }) => !isMissingKey(id)).map(mindCard).join('')}${intoRow('rickkeys', 'key', tr('rick.keys'), keysSummary())}${startsLocal() ? toggle(tr('rick.leaves'), cfg.rick.leaves, 'rickleaves') : ''}<div class="hint">${tr('rick.sends')}</div>${modeRows()}${intoRow('rickmemory', 'memory', tr('rick.memory'), tr('rick.memories', { n: rickMemories.all().length }))}${intoRow('rickvoice', 'mic', tr('rick.voice'), voiceSummary())}` : '');

Object.assign(A, {
  rickon() { saveRick({ on: !cfg.rick.on }); if (cfg.rick.on) { findMinds(); lookAround() } },
  rickleaves() { saveRick({ leaves: !cfg.rick.leaves }) }
});
const opensSettingPage = A.sub;
A.sub = page => { opensSettingPage(page); isWarningFree = false; forgetting = ''; if (page === 'rick' && cfg.rick.on) { findMinds(); readRickVoice(); lookAround(); S.confirming = '' } if (page === 'rickkeys') findMinds(); if (page === 'rickvoice') readRickVoice() };
