/* Where Rick waits: a place of his own at the left of the closed island, whatever it shows, so his ball is never taken
   for a part of it. It has no ground: a dark disc behind the ball looked like a border. He leaves it only to talk, and with the island open or out of the way there is nowhere to sit. */

const seat = $('#seat');
SHAPES.push(seat);
const isBallHome = () => cfg.rick.on && !S.exp && !S.drop && !S.choosing && !isTucked();
/* called by every draw, before the island is measured */
function seatRick() {
  const isEmpty = !isBallHome(), says = tr('rick.voice_open');
  if (seat.classList.contains('off') !== isEmpty) { seat.classList.toggle('off', isEmpty); areaChanges() }
  // For who asked Windows for less motion, a ring says that the microphone is open.
  seat.classList.toggle('is-open', !!rickEars && lessMotion.matches);
  // Its colour says how much he asks, which may change with nothing else on the island.
  if (ballCanvas.drawnAs !== pictureInUse() || isAtWork()) wakeOrb();
  if (seat.dataset.tip !== says) { seat.dataset.tip = says; seat.setAttribute('aria-label', says) }
}
