/* What can be drawn on a picture. Each shape is { tool, color, points }, in the pixels of the picture. */

/* thick enough to be seen in a big picture, and not to cover a small one */
const lineWidth = (w, h) => Math.max(3, Math.round(Math.max(w, h) / 320));
/* the two short lines at the end of an arrow */
function arrowHead([from, to], width) {
  const turn = Math.atan2(to.y - from.y, to.x - from.x), long = Math.min(width * 6, Math.hypot(to.x - from.x, to.y - from.y));
  return [-1, 1].map(side => ({ x: to.x - long * Math.cos(turn + side * 0.5), y: to.y - long * Math.sin(turn + side * 0.5) }));
}
const MARK_TOOLS = {
  pen(ink, points) {
    ink.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(({ x, y }) => ink.lineTo(x, y));
  },
  arrow(ink, points, width) {
    const [from, to] = points, [left, right] = arrowHead(points, width);
    ink.moveTo(from.x, from.y); ink.lineTo(to.x, to.y);
    ink.moveTo(left.x, left.y); ink.lineTo(to.x, to.y); ink.lineTo(right.x, right.y);
  },
  box(ink, [from, to]) { ink.rect(from.x, from.y, to.x - from.x, to.y - from.y) }
};
/* only the pen remembers the way; the others have a beginning and an end */
const nextPoints = (tool, points, at) => tool === 'pen' ? [...points, at] : [points[0], at];
const isDrawn = ({ points }) => points.length > 1 && points.some(({ x, y }) => Math.hypot(x - points[0].x, y - points[0].y) > 3);
function drawShape(ink, { tool, color, points }, width) {
  ink.strokeStyle = color; ink.lineWidth = width; ink.lineCap = ink.lineJoin = 'round';
  ink.beginPath(); MARK_TOOLS[tool](ink, points, width); ink.stroke();
}
