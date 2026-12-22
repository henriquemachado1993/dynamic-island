/* Pill or notch: floating below the edge, or growing out of it. */

const isNotch = () => cfg.shape === 'notch';
function cornerRadius(height) {
  const round = height < 60 ? (isNotch() ? 14 : height / 2) : 30;
  if (!isNotch()) return `${round}px`;
  return cfg.pos === 'bottom' ? `${round}px ${round}px 0 0` : `0 0 ${round}px ${round}px`;
}
const shapeRow = () => line(tr('settings.shape'), seg('shape', [['pill', tr('settings.pill')], ['notch', tr('settings.notch')]]));
