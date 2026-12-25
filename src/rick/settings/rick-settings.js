/* The first part of the page of Rick: whether he is ready, one button for what is missing, and his shortcut. */

P.rick = '<circle cx="12" cy="12" r="7.500"/><path d="M8.500 11a4.500 4.500 0 0 1 4-3"/>';

const rickSummary = () => !cfg.rick.on ? tr('rick.off') : mindsInUse().map(({ id }) => mindName(id)).join(', ') || tr('rick.no_ai');
const isMissingPart = page => !!RICK_PARTS[page].isMissing?.();
const isOfferedPart = page => !!RICK_PARTS[page].isOffered?.();
/* the next step comes first: without an AI the rest is of little use */
const startState = () => isMissingPart('rickai') ? ['rick.start_no_ai', 'rick.start_step'] : isMissingPart('rickhear') || isOfferedPart('rickhear') ? ['rick.start_written', 'rick.start_written_hint'] : ['rick.start_ready', 'rick.start_ready_hint'];
function startRow(page, text, solve) {
  const name = tr(RICK_MENU[page][1]);
  if (isOfferedPart(page)) return rowSaying(name, `${tr('rick.optional')}. ${text}`, fixButton(fix('sub:' + page, tr(solve))), `<span class="offered">${I(RICK_MENU[page][0])}</span>`);
  return isMissingPart(page) ? rowSaying(name, text, fixButton(fix('sub:' + page, tr(solve)), 'a'), `<span class="warned">${I('alert')}</span>`)
    : `<button class="row" data-do="sub:${page}"><span class="fine">${I('ok')}</span><span class="g">${name}<small class="wrap">${text}</small></span>${I('more')}</button>`;
}
RICK_PARTS.rick = {
  opens() { RICK_PARTS.rickai.opens(); RICK_PARTS.rickhear.opens(); RICK_PARTS.rickspeak.opens() },
  draw() {
    const [title, hint] = startState();
    return `<div class="rick-start">${ballButton(orb())}<span class="g"><b>${tr(title)}</b><small>${tr(hint)}</small></span></div>
      <div class="card">${startRow('rickai', mindsReady().map(({ id }) => mindName(id)).join(', ') || tr('rick.none_ready'), 'check.choose')}${startRow('rickhear', hearingSummary(), voicePercent != null ? 'common.view' : voiceBroken ? 'check.solve' : 'rick.voice_download')}${startRow('rickspeak', speakingSummary(), 'check.choose')}</div>
      <div class="card">${shortcutRow('talk')}</div><div class="hint">${tr('rick.voice_keys')}</div>`;
  }
};
