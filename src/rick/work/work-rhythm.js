/* When each thing happens while Rick works: every stroke has its key, its hand and its moment, so the hands, the keys that
   light up and what goes along the wire agree. Times are in seconds and places in points, of 54 across the ball. */

const between = (from, to, part) => from + (to - from) * part;
/* arrives a little past its place, and comes back */
const popsIn = part => { const left = Math.min(1, Math.max(0, part)) - 1; return 1 + 2.2 * left ** 3 + 1.2 * left ** 2 };

/* he types for a while and stops to think */
const STROKES_A_SECOND = 6.5, TYPES_FOR = 5, TYPING_CYCLE = 6.4;
const strokesBy = time => (Math.floor(time / TYPING_CYCLE) * TYPES_FOR + Math.min(time % TYPING_CYCLE, TYPES_FOR)) * STROKES_A_SECOND;
const thinksAt = time => upAndDown(TYPES_FOR + 0.05, TYPES_FOR + 0.3, TYPING_CYCLE - 0.25, TYPING_CYCLE, time % TYPING_CYCLE);
/* the left hand has the even strokes, on its side of the keyboard */
const keyOfStroke = stroke => ({ column: (stroke % 2 ? 4 : 0) + (stroke * 5 + Math.floor(stroke / 3)) % 3, row: (stroke * 3 + Math.floor(stroke / 5)) % 2 });
/* where a hand is: on its way from its last key to the next one, and down when it gets there */
function handTyping(side, strokes, placeOf) {
  const whole = Math.floor(strokes), last = whole % 2 === side ? whole : whole - 1, went = strokes - last;
  const [fromX, fromY] = placeOf(keyOfStroke(Math.max(0, last))), [toX, toY] = placeOf(keyOfStroke(Math.max(0, last + 2)));
  const part = easedBetween(0.7, 1.9, went), press = Math.min(1, arch(-0.35, 0.55, went) + arch(1.65, 2.55, went));
  return { x: between(fromX, toX, part), y: between(fromY, toY, part) - 3 * (1 - press), press };
}

/* over the words of the island, from left to right, and back in a jump */
const READS_FOR = 1.7;
function readingAt(time) { const part = time % READS_FOR / READS_FOR; return part < 0.86 ? 0.4 + 0.55 * part / 0.86 : 0.95 - 0.55 * easedBetween(0.86, 1, part) }

/* a small screen that he takes from his side into the island, one after the other */
const HOLOGRAM_FOR = 2.3;
function hologramAt(time, edge) {
  const part = time % HOLOGRAM_FOR / HOLOGRAM_FOR, way = easedBetween(0.22, 0.64, part);
  return { number: Math.floor(time / HOLOGRAM_FOR), part, way, x: between(-3, edge, way), y: between(13.5, 4, way) - 3 * Math.sin(way * Math.PI), size: 1 - 0.95 * easedBetween(0.52, 0.65, part) };
}

/* how near his mouth the mug is */
const SIP_CYCLE = 6.2;
const sipAt = time => upAndDown(3.4, 3.9, 4.8, 5.3, time % SIP_CYCLE);
