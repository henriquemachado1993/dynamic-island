/* Whether anybody can see the island: not behind something over the whole screen, nor with the computer locked. What moves
   only to be seen stops meanwhile, because a hidden window is still drawn, and cost as much as one in view. Clocks,
   reminders and notices go on: only the drawing stops. */

const outOfSight = { covered: false, away: false };
const isSeen = () => !outOfSight.covered && !outOfSight.away;
/* what else has to stop or go on */
const SIGHT_CHANGED = [];
function changeSight(why, is) {
  outOfSight[why] = is;
  document.documentElement.classList.toggle('unseen', !isSeen());
  // The animations are made again when it is back.
  if (isSeen()) { keepPace(isl); keepPace(bub) }
  areaChanges();
  SIGHT_CHANGED.forEach(tell => tell());
}
for (const why of Object.keys(outOfSight)) listen(why, is => changeSight(why, !!is));
