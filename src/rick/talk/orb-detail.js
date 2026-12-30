/* How finely Rick's ball is drawn. It takes more points than the screen has, and the browser joins them, which is what
   smooths its edge. The browser joins no more than four into one, so the card draws the finest one twice as large as it
   is kept, and joins them on the way. The edges themselves are as soft as one point of the screen (orb-shader.js). */

/* how many points across for each one of the screen */
const ORB_DETAILS = { light: 1, medium: 1.5, high: 2, finest: 4 };
const MOST_KEPT = 2;
const detailInUse = () => Object.hasOwn(ORB_DETAILS, cfg.rick.detail) ? cfg.rick.detail : 'high';
/* across the ball: `seen` on the screen, `drawn` by the card and `kept` on the page */
function pointsAcross({ clientWidth }) {
  const seen = clientWidth * devicePixelRatio, finer = ORB_DETAILS[detailInUse()], kept = Math.round(seen * Math.min(finer, MOST_KEPT));
  return { seen, kept, drawn: finer > MOST_KEPT ? kept * finer / MOST_KEPT : kept };
}
/* takes what the card drew in the corner of its canvas */
const takeFromCard = (ink, canvas, drawn, kept) => ink.drawImage(canvas, 0, canvas.height - drawn, drawn, drawn, 0, 0, kept, kept);
