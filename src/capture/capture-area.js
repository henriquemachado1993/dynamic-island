/* The area being drawn, in numbers only: where a drag leaves it, always inside the screen. */

const SMALLEST_PART = 16;
const between = (value, least, most) => Math.max(least, Math.min(value, most));

/* a corner pulled from the opposite one, which stays */
function pulledArea(fixed, at, room) {
  const x = between(at.x, 0, room.w), y = between(at.y, 0, room.h);
  return { x: Math.min(fixed.x, x), y: Math.min(fixed.y, y), w: Math.abs(x - fixed.x), h: Math.abs(y - fixed.y) };
}
const movedArea = (area, dx, dy, room) => ({ ...area, x: between(area.x + dx, 0, room.w - area.w), y: between(area.y + dy, 0, room.h - area.h) });
const isWorthCapturing = area => area.w >= SMALLEST_PART && area.h >= SMALLEST_PART;
/* the corner that stays when `corner` is pulled: 'lt' is left and top */
const oppositeCorner = (area, corner) => ({ x: corner[0] === 'l' ? area.x + area.w : area.x, y: corner[1] === 't' ? area.y + area.h : area.y });
/* what the page measures becomes real pixels */
function realArea({ x, y, w, h }, scale) {
  const left = Math.round(x * scale), top = Math.round(y * scale);
  return { x: left, y: top, w: Math.round((x + w) * scale) - left, h: Math.round((y + h) * scale) - top };
}
